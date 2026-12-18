import { TURN_STEP, type Track } from "../model/types";
import { isStartPiece } from "../catalog";
import { buildLayout, CLOSE_TOLERANCE, connectedEntryIndices, PORT_JOIN_DISTANCE, TRACK_WIDTH, type Closure, type PieceLookup, type TrackLayout } from "./layout";
import { encodePair, isPairIndex } from "./pair-key";
import { pointInPolygon } from "./polygon";
import type { Point, Sample } from "./sample";

/** 错误：赛道不可用；警告：可以搭建但可能有问题；提示：状态说明 */
export type IssueLevel = "error" | "warning" | "info";

export interface Issue {
  code: IssueCode;
  level: IssueLevel;
  message: string;
  /** 相关模块在序列中的位置 */
  pieceIndex?: number;
  /** 重叠类问题里另一个模块的位置 */
  otherIndex?: number;
}

export type IssueCode =
  | "unknown-piece"
  | "not-closed"
  | "height-not-zero"
  | "drop-too-high"
  | "overlap"
  | "clearance"
  | "joint-gap"
  | "roll-not-level";

/** 立体交叉的最小净空（毫米），来自零件规范，规范本身标注为暂定值 */
export const CLEARANCE = 75;
/** 高度差小于此值视为同一高度重叠 */
export const SAME_HEIGHT = 25;
/** 缓存布局里的轨宽损坏时回退到五轨默认宽度，与 buildLayout 保持一致。 */
const DEFAULT_TRACK_WIDTH = TRACK_WIDTH[5];

/** 摆放并校验 */
export function analyzeTrack(track: Track, lookup?: PieceLookup) {
  const layout = buildLayout(track, lookup);
  return { layout, issues: validateLayout(layout) };
}

/** 对摆放结果做校验。摆放本身总是成功的，问题以列表形式返回 */
export function validateLayout(layout: TrackLayout): Issue[] {
  const issues: Issue[] = [];
  // 布局可能来自外部缓存/持久化数据；模块列表缺失或非数组时读取 length 会抛 TypeError。
  // 与闭合表、轨宽的净化一致：没有可用模块时按空赛道校验，只给出既有的闭合提示。
  const safeLayout = layout && typeof layout === "object" ? layout : null;
  const pieces = safeLayout && Array.isArray(safeLayout.pieces) ? safeLayout.pieces : [];
  const closure = safeLayout?.closure ?? emptyClosure();
  // 布局可能来自外部缓存；轨宽非有限会让重叠高度差变成 NaN，进而漏报净空或误报重叠。
  const trackWidth = safeLayout && Number.isFinite(safeLayout.trackWidth) && safeLayout.trackWidth >= 0
    ? safeLayout.trackWidth
    : DEFAULT_TRACK_WIDTH;
  // 闭合结果可能来自导入/持久化的损坏布局；接合表本身也要校验，
  // 否则 checkOverlaps / checkRoll 在读取长度或解构表项时会抛错。
  const joinedPairs = safeJoinedPairs(closure.joinedPairs);
  const closed = closure.closed === true && closure.loops === 1;

  for (let pieceIndex = 0; pieceIndex < pieces.length; pieceIndex++) {
    const p = pieces[pieceIndex]!;
    if (!p.def) {
      issues.push({
        code: "unknown-piece",
        level: "error",
        message: `第 ${p.index + 1} 个模块在零件目录中不存在`,
        pieceIndex: p.index,
      });
    }
  }

  if (pieces.length > 1) {
    // 闭合缓存可能来自导入/持久化数据；非有限高度差无从判断，跳过提示而不是显示 Infinity mm。
    const finiteHeightDiff = Number.isFinite(closure.heightDiff);
    // 闭合只看是否成环；高度不一致降级为提示，不再否定闭合状态
    if (finiteHeightDiff && closed && Math.abs(closure.heightDiff) > CLOSE_TOLERANCE.height) {
      issues.push({
        code: "height-not-zero",
        level: "warning",
        message: `赛道成环处高度相差 ${closure.heightDiff.toFixed(0)} mm`,
      });
    } else if (!closed) {
      issues.push({
        code: "not-closed",
        level: "info",
        message: describeClosure(closure),
      });
    }
  }

  issues.push(...checkJoints(pieces));
  issues.push(...checkDrops(pieces));
  issues.push(...checkOverlaps(pieces, joinedPairs, trackWidth));
  issues.push(...checkRoll(pieces, { ...closure, closed }, joinedPairs));

  return issues;
}

function emptyClosure(): Closure {
  return { closed: false, loops: 0, offset: 0, headingDiff: 0, heightDiff: 0, joinedPairs: [] };
}

/** 只保留真正是「两个整数下标」的接合对，损坏条目按不存在处理。 */
export function safeJoinedPairs(value: Closure["joinedPairs"] | null | undefined): Array<[number, number]> {
  if (!Array.isArray(value)) return [];
  const result: Array<[number, number]> = [];
  for (let index = 0; index < value.length; index++) {
    const pair = value[index];
    if (Array.isArray(pair) && pair.length >= 2
      && isPairIndex(pair[0]) && isPairIndex(pair[1])) {
      result.push([pair[0]!, pair[1]!]);
    }
  }
  return result;
}

function describeClosure(closure: TrackLayout["closure"]): string {
  if (closure.loops > 1) return `赛道有 ${closure.loops} 个环，请调整为有且仅有一个环`;
  // 导入数据或自由摆放坐标可能是 NaN/Infinity；格式化前先过滤，避免给用户展示无意义的「NaN cm」。
  const finite = (value: number) => (Number.isFinite(value) ? value : 0);
  const offset = finite(closure.offset);
  const headingDiff = finite(closure.headingDiff);
  const heightDiff = finite(closure.heightDiff);
  const parts = [`末端距离起点 ${offset.toFixed(1)} cm`];
  if (Math.abs(headingDiff) > 1) parts.push(`朝向相差 ${headingDiff.toFixed(1)}°`);
  if (Math.abs(heightDiff) > 2) parts.push(`高度相差 ${heightDiff.toFixed(0)} mm`);
  return `赛道尚未成环：${parts.join("，")}`;
}

/** 模块入口没有接到任何端口时才提醒；数组顺序不等于视觉连接顺序 */
function checkJoints(pieces: PieceRow[]): Issue[] {
  const issues: Issue[] = [];
  const connected = connectedEntryIndices(pieces);
  for (let pieceIndex = 0; pieceIndex < pieces.length; pieceIndex++) {
    const p = pieces[pieceIndex]!;
    // 起点本身就是赛道入口，入口悬空是正常现象；多起点赛道里每个额外起点都如此。
    if (p.index === 0 || !p.def || isStartPiece(p.def.id)) continue;
    if (!connected.has(p.index)) {
      issues.push({
        code: "joint-gap",
        level: "warning",
        message: `第 ${p.index + 1} 个模块（${p.def.name}）的入口没有接到其他模块上`,
        pieceIndex: p.index,
      });
    }
  }
  return issues;
}

/** 断崖：当前高度必须不低于落差，否则会落到地面以下 */
function checkDrops(pieces: TrackLayout["pieces"]): Issue[] {
  const issues: Issue[] = [];
  for (let pieceIndex = 0; pieceIndex < pieces.length; pieceIndex++) {
    const p = pieces[pieceIndex]!;
    const h = p.def?.height;
    if (!h || h.kind !== "drop" || h.height <= 0) continue;
    // 反接断崖的高度剖面倒放后是抬升（heightDelta(reverse) 为正），不会落到地面以下，
    // 只有正接下降的断崖才需要检查入口高度是否足够。
    if (p.piece.reverse) continue;
    // 导入数据的落差可能是 NaN/Infinity：无从判断高度是否足够，跳过校验而不是报误导性错误。
    if (!Number.isFinite(h.height)) continue;
    // 前序模块叠加出非有限高度时（例如极大落差累加溢出），同样无法判断当前断崖是否足够。
    if (!Number.isFinite(p.entry.z)) continue;
    if (p.entry.z < h.height - 0.5) {
      issues.push({
        code: "drop-too-high",
        level: "error",
        message: `${p.def?.name}处高度 ${p.entry.z.toFixed(0)} mm，低于落差 ${h.height} mm`,
        pieceIndex: p.index,
      });
    }
  }
  return issues;
}

/**
 * 重叠检测：比较任意两个不相邻模块的左边缘、中心线和右边缘。
 * 只有相邻模块才允许共用边界；高度差足够时允许立体交叉。
 */
function checkOverlaps(pieces: PieceRow[], joinedPairs: Array<[number, number]>, trackWidth: number): Issue[] {
  const issues: Issue[] = [];
  // 用数值编码代替 `${a}-${b}` 字符串：模块下标不会超过 65535，
  // 内层循环只有真正包围盒相交时才需要构造键，省去每对模块一次字符串分配。
  const joined = new Set<number>();
  for (let pairIndex = 0; pairIndex < joinedPairs.length; pairIndex++) {
    const [a, b] = joinedPairs[pairIndex]!;
    joined.add(encodePair(Math.min(a, b), Math.max(a, b)));
  }
  for (let i = 0; i < pieces.length; i++) {
    const a = pieces[i];
    if (!a.def) continue;
    for (let j = i + 1; j < pieces.length; j++) {
      const b = pieces[j];
      if (!b.def) continue;
      // 端口接上的模块共用边界，不算重叠。
      // 不能按数组距离跳过「相邻」模块：数组顺序只是添加顺序，自由拖动后相邻项可能
      // 完全分家却仍重叠；只有真正端口相连的才应豁免。
      if (!overlapsBounds(a.bounds, b.bounds)) continue;
      if (joined.has(encodePair(i, j))) continue;
      const gap = minHeightGap(a, b, trackWidth);
      if (gap === null) continue;
      const where = `${a.def.name}（第 ${a.index + 1} 个）与${b.def.name}（第 ${b.index + 1} 个）`;
      if (gap < SAME_HEIGHT) {
        issues.push({ code: "overlap", level: "error", message: `${where}在同一高度重叠`, pieceIndex: i, otherIndex: j });
      } else if (gap < CLEARANCE) {
        issues.push({
          code: "clearance",
          level: "warning",
          message: `${where}上下重叠，高度差 ${gap.toFixed(0)} mm，小于净空 ${CLEARANCE} mm`,
          pieceIndex: i,
          otherIndex: j,
        });
      }
    }
  }
  return issues;
}

function overlapsBounds(a: { minX: number; maxX: number; minY: number; maxY: number }, b: typeof a): boolean {
  // 布局可能来自外部缓存；包围盒缺失或非有限时无法可靠判断相交。
  // 按「不相交」跳过这对模块，避免读取 minX 抛错中断整轮重叠检测。
  if (!validBounds(a) || !validBounds(b)) return false;
  return a.minX <= b.maxX && b.minX <= a.maxX && a.minY <= b.maxY && b.minY <= a.maxY;
}

function validBounds(value: unknown): value is { minX: number; maxX: number; minY: number; maxY: number } {
  return Boolean(value) && typeof value === "object"
    && Number.isFinite((value as { minX: number }).minX)
    && Number.isFinite((value as { maxX: number }).maxX)
    && Number.isFinite((value as { minY: number }).minY)
    && Number.isFinite((value as { maxY: number }).maxY);
}

/** 两个模块相交处的最小高度差；不相交时返回 null */
function minHeightGap(a: PieceRow, b: PieceRow, trackWidth: number): number | null {
  let best: number | null = null;
  const linesA = reusableLinesA;
  const linesB = reusableLinesB;
  linesA[0] = a.samples.left;
  linesA[1] = a.samples.centerline;
  linesA[2] = a.samples.right;
  linesB[0] = b.samples.left;
  linesB[1] = b.samples.centerline;
  linesB[2] = b.samples.right;
  for (let lineAIndex = 0; lineAIndex < linesA.length; lineAIndex++) {
    const la = linesA[lineAIndex]!;
    for (let lineIndex = 0; lineIndex < linesB.length; lineIndex++) {
      const gap = polylineGap(la, linesB[lineIndex]!);
      if (gap !== null && (best === null || gap < best)) best = gap;
    }
  }
  // 平行重合的线段不会产生交点，用点包含补查，高度取最近采样点的值
  if (best === null) {
    const anyInside = (lines: Sample[][], outline: Point[]) => {
      for (let lineIndex = 0; lineIndex < lines.length; lineIndex++) {
        const line = lines[lineIndex]!;
        for (let pointIndex = 0; pointIndex < line.length; pointIndex++) {
          if (pointInPolygon(line[pointIndex]!, outline)) return true;
        }
      }
      return false;
    };
    const insideB = anyInside(linesB, a.samples.outline);
    const insideA = anyInside(linesA, b.samples.outline);
    if (insideB || insideA) best = minCenterlineGap(a, b, trackWidth);
  }
  return best;
}

/** 同步校验中 minHeightGap 逐对调用，复用三条线的容器避免每对分配。 */
const reusableLinesA: Sample[][] = [[], [], []];
const reusableLinesB: Sample[][] = [[], [], []];

/** 两个模块中心线之间的最小高度差 */
function minCenterlineGap(a: PieceRow, b: PieceRow, trackWidth: number): number {
  let best = Infinity;
  const rangeSq = trackWidth * trackWidth;
  const lineA = a.samples.centerline;
  const lineB = b.samples.centerline;
  for (let indexA = 0; indexA < lineA.length; indexA++) {
    const sa = lineA[indexA]!;
    for (let indexB = 0; indexB < lineB.length; indexB++) {
      const sb = lineB[indexB]!;
      const dx = sa.x - sb.x;
      const dy = sa.y - sb.y;
      if (dx * dx + dy * dy <= rangeSq) {
        // 直接相减可能在两个相反的极大有限高度间溢出为 Infinity；
        // 钳到有限极值保留“高度差极大”的含义，避免末尾把 best 当作未赋值而返回 0。
        const gap = Math.abs(sa.z - sb.z);
        const finiteGap = Number.isFinite(gap) ? gap : Number.MAX_VALUE;
        best = Math.min(best, finiteGap);
      }
    }
  }
  return Number.isFinite(best) ? best : 0;
}

type PieceRow = TrackLayout["pieces"][number];

function polylineGap(a: Sample[], b: Sample[]): number | null {
  let best: number | null = null;
  for (let i = 0; i + 1 < a.length; i++) {
    const a0 = a[i]!;
    const a1 = a[i + 1]!;
    const aMinX = a0.x < a1.x ? a0.x : a1.x;
    const aMaxX = a0.x > a1.x ? a0.x : a1.x;
    const aMinY = a0.y < a1.y ? a0.y : a1.y;
    const aMaxY = a0.y > a1.y ? a0.y : a1.y;
    const d1x = a1.x - a0.x;
    const d1y = a1.y - a0.y;
    for (let j = 0; j + 1 < b.length; j++) {
      const b0 = b[j]!;
      const b1 = b[j + 1]!;
      const bMinX = b0.x < b1.x ? b0.x : b1.x;
      const bMaxX = b0.x > b1.x ? b0.x : b1.x;
      const bMinY = b0.y < b1.y ? b0.y : b1.y;
      const bMaxY = b0.y > b1.y ? b0.y : b1.y;
      // 包围盒不相交的线段不可能有交点，先于行列式判断跳过。
      if (
        aMaxX < bMinX || bMaxX < aMinX || aMaxY < bMinY || bMaxY < aMinY
      ) continue;
      const d2x = b1.x - b0.x;
      const d2y = b1.y - b0.y;
      const denom = d1x * d2y - d1y * d2x;
      if (Math.abs(denom) < 1e-9) continue;
      const ex = b0.x - a0.x;
      const ey = b0.y - a0.y;
      const t = (ex * d2y - ey * d2x) / denom;
      const u = (ex * d1y - ey * d1x) / denom;
      if (t < 0 || t > 1 || u < 0 || u > 1) continue;
      const za = a0.z + (a1.z - a0.z) * t;
      const zb = b0.z + (b1.z - b0.z) * u;
      const gap = Math.abs(za - zb);
      if (best === null || gap < best) best = gap;
    }
  }
  return best;
}

/** 渐变横坡在闭合处应当转回水平 */
function checkRoll(pieces: PieceRow[], closure: Closure, joinedPairs: Array<[number, number]>): Issue[] {
  if (!closure.closed || pieces.length < 2) return [];
  const startEntry = pieces[0]!.entry;
  // 数组末件未必是闭环的收口件：尾部追加游离块或重排后，真正回到起点入口的是另一块。
  // 用接合关系找到与起点入口相连的端口，取该处的横坡再判断，避免漏报。
  let rawRoll: number | undefined;
  let bestDistance = PORT_JOIN_DISTANCE;
  for (const [a, b] of joinedPairs) {
    const other = a === 0 ? b : b === 0 ? a : -1;
    const piece = pieces[other];
    if (!piece?.def) continue;
    const entryDistance = Math.hypot(piece.entry.x - startEntry.x, piece.entry.y - startEntry.y);
    const exitDistance = Math.hypot(piece.exit.x - startEntry.x, piece.exit.y - startEntry.y);
    const distance = Math.min(entryDistance, exitDistance);
    if (distance <= bestDistance) {
      bestDistance = distance;
      rawRoll = entryDistance <= exitDistance ? piece.entry.roll : piece.exit.roll;
    }
  }
  if (rawRoll === undefined) rawRoll = pieces[pieces.length - 1].exit.roll;
  // 导入数据的横坡可能是 NaN/Infinity：取模后仍是 NaN，会被误判成「没转回水平」。
  // 非法数值无从判断水平与否，跳过校验而不是给出误导性的警告。
  if (!Number.isFinite(rawRoll)) return [];
  const roll = Math.abs(rawRoll) % 360;
  const nearest = Math.min(roll, 360 - roll);
  if (nearest <= TURN_STEP) return [];
  return [{ code: "roll-not-level", level: "warning", message: "赛道回到起点时路面没有转回水平" }];
}
