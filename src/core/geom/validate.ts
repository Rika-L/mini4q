import type { Track } from "../model/types";
import { TURN_STEP } from "../model/types";
import { buildLayout, CLOSE_TOLERANCE, type PieceLookup, type TrackLayout } from "./layout";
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
  | "first-not-start"
  | "unknown-piece"
  | "not-closed"
  | "height-not-zero"
  | "drop-too-high"
  | "overlap"
  | "clearance"
  | "joint-gap"
  | "slope-unbalanced"
  | "bank-unpaired"
  | "roll-not-level";

/** 立体交叉的最小净空（毫米），来自零件规范，规范本身标注为暂定值 */
export const CLEARANCE = 75;
/** 高度差小于此值视为同一高度重叠 */
export const SAME_HEIGHT = 25;

const START_DEF_ID = "start";

/** 摆放并校验 */
export function analyzeTrack(track: Track, lookup?: PieceLookup) {
  const layout = buildLayout(track, lookup);
  return { layout, issues: validateLayout(layout) };
}

/** 对摆放结果做校验。摆放本身总是成功的，问题以列表形式返回 */
export function validateLayout(layout: TrackLayout): Issue[] {
  const issues: Issue[] = [];
  const pieces = layout.pieces;

  const first = pieces[0];
  if (!first || first.piece.defId !== START_DEF_ID) {
    issues.push({
      code: "first-not-start",
      level: "error",
      message: "赛道的第一个模块必须是起点",
      pieceIndex: 0,
    });
  }

  for (const p of pieces) {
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
    const { closure } = layout;
    // 闭合只看是否成环；高度不一致降级为提示，不再否定闭合状态
    if (closure.loops === 1 && Math.abs(closure.heightDiff) > CLOSE_TOLERANCE.height) {
      issues.push({
        code: "height-not-zero",
        level: "warning",
        message: `赛道成环处高度相差 ${closure.heightDiff.toFixed(0)} mm`,
      });
    } else if (!closure.closed) {
      issues.push({
        code: "not-closed",
        level: "info",
        message: describeClosure(closure),
      });
    }
  }

  issues.push(...checkJoints(pieces));
  issues.push(...checkDrops(pieces));
  issues.push(...checkOverlaps(pieces, layout.closure.joinedPairs, layout.trackWidth));
  issues.push(...checkSlopes(pieces));
  issues.push(...checkBanks(pieces));
  issues.push(...checkRoll(pieces, layout));

  return issues;
}

function describeClosure(closure: TrackLayout["closure"]): string {
  if (closure.loops > 1) return `赛道有 ${closure.loops} 个环，请调整为有且仅有一个环`;
  const parts = [`末端距离起点 ${closure.offset.toFixed(1)} cm`];
  if (Math.abs(closure.headingDiff) > 1) parts.push(`朝向相差 ${closure.headingDiff.toFixed(1)}°`);
  if (Math.abs(closure.heightDiff) > 2) parts.push(`高度相差 ${closure.heightDiff.toFixed(0)} mm`);
  return `赛道尚未成环：${parts.join("，")}`;
}

/** 自由摆放后，模块可能没有接到前一个模块的出口上 */
function checkJoints(pieces: PieceRow[]): Issue[] {
  const issues: Issue[] = [];
  for (const p of pieces) {
    if (p.index === 0 || !p.def) continue;
    if (p.joint.gap > CLOSE_TOLERANCE.position || Math.abs(p.joint.headingDiff) > CLOSE_TOLERANCE.heading) {
      const parts = [`相距 ${p.joint.gap.toFixed(1)} cm`];
      if (Math.abs(p.joint.headingDiff) > CLOSE_TOLERANCE.heading) parts.push(`朝向相差 ${p.joint.headingDiff.toFixed(0)}°`);
      issues.push({
        code: "joint-gap",
        level: "warning",
        message: `第 ${p.index + 1} 个模块（${p.def.name}）没有接到前一个模块上：${parts.join("，")}`,
        pieceIndex: p.index,
      });
    }
  }
  return issues;
}

/** 断崖：当前高度必须不低于落差，否则会落到地面以下 */
function checkDrops(pieces: TrackLayout["pieces"]): Issue[] {
  const issues: Issue[] = [];
  for (const p of pieces) {
    const h = p.def?.height;
    if (!h || h.kind !== "drop" || h.height <= 0) continue;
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
  const joined = new Set(joinedPairs.map(([a, b]) => `${a}-${b}`));
  for (let i = 0; i < pieces.length; i++) {
    const a = pieces[i];
    if (!a.def) continue;
    for (let j = i + 2; j < pieces.length; j++) {
      const b = pieces[j];
      if (!b.def) continue;
      // 端口接上的模块共用边界，不算重叠；闭合处未必是第 1 个和最后 1 个
      if (joined.has(`${i}-${j}`)) continue;
      if (!overlapsBounds(a.bounds, b.bounds)) continue;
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
  return a.minX <= b.maxX && b.minX <= a.maxX && a.minY <= b.maxY && b.minY <= a.maxY;
}

/** 两个模块相交处的最小高度差；不相交时返回 null */
function minHeightGap(a: PieceRow, b: PieceRow, trackWidth: number): number | null {
  let best: number | null = null;
  const linesA = [a.samples.left, a.samples.centerline, a.samples.right];
  const linesB = [b.samples.left, b.samples.centerline, b.samples.right];
  for (const la of linesA) {
    for (const lb of linesB) {
      const gap = polylineGap(la, lb);
      if (gap !== null && (best === null || gap < best)) best = gap;
    }
  }
  // 平行重合的线段不会产生交点，用点包含补查，高度取最近采样点的值
  if (best === null) {
    const insideB = linesB.some((line) => line.some((s) => pointInPolygon(s, a.samples.outline)));
    const insideA = linesA.some((line) => line.some((s) => pointInPolygon(s, b.samples.outline)));
    if (insideB || insideA) best = minCenterlineGap(a, b, trackWidth);
  }
  return best;
}

/** 两个模块中心线之间的最小高度差 */
function minCenterlineGap(a: PieceRow, b: PieceRow, trackWidth: number): number {
  let best = Infinity;
  for (const sa of a.samples.centerline) {
    for (const sb of b.samples.centerline) {
      if (Math.hypot(sa.x - sb.x, sa.y - sb.y) <= trackWidth) best = Math.min(best, Math.abs(sa.z - sb.z));
    }
  }
  return Number.isFinite(best) ? best : 0;
}

type PieceRow = TrackLayout["pieces"][number];

function polylineGap(a: Sample[], b: Sample[]): number | null {
  let best: number | null = null;
  for (let i = 0; i + 1 < a.length; i++) {
    for (let j = 0; j + 1 < b.length; j++) {
      const hit = segmentHit(a[i], a[i + 1], b[j], b[j + 1]);
      if (!hit) continue;
      const za = a[i].z + (a[i + 1].z - a[i].z) * hit.t;
      const zb = b[j].z + (b[j + 1].z - b[j].z) * hit.u;
      const gap = Math.abs(za - zb);
      if (best === null || gap < best) best = gap;
    }
  }
  return best;
}

/** 两线段的交点参数；不相交或平行时返回 null */
function segmentHit(p1: Point, p2: Point, p3: Point, p4: Point): { t: number; u: number } | null {
  const d1x = p2.x - p1.x;
  const d1y = p2.y - p1.y;
  const d2x = p4.x - p3.x;
  const d2y = p4.y - p3.y;
  const denom = d1x * d2y - d1y * d2x;
  if (Math.abs(denom) < 1e-9) return null;
  const ex = p3.x - p1.x;
  const ey = p3.y - p1.y;
  const t = (ex * d2y - ey * d2x) / denom;
  const u = (ex * d1y - ey * d1x) / denom;
  if (t < 0 || t > 1 || u < 0 || u > 1) return null;
  return { t, u };
}

/** 上坡与下坡的数量应当配平 */
function checkSlopes(pieces: PieceRow[]): Issue[] {
  let up = 0;
  let down = 0;
  for (const p of pieces) {
    const h = p.def?.height;
    if (h?.kind === "slope") {
      if (h.rise > 0) up += 1;
      else if (h.rise < 0) down += 1;
    }
  }
  if (up === down) return [];
  return [
    {
      code: "slope-unbalanced",
      level: "warning",
      message:
        up > down
          ? `上坡 ${up} 个、下坡 ${down} 个：坡头 → ··· → 坡尾 应成对使用，还缺 ${up - down} 个坡尾`
          : `上坡 ${up} 个、下坡 ${down} 个：坡头 → ··· → 坡尾 应成对使用，还缺 ${down - up} 个坡头`,
    },
  ];
}

/** 横坡引入段（路面从水平转到 N°）与引出段（转回水平）应当成对使用 */
function checkBanks(pieces: PieceRow[]): Issue[] {
  let ins = 0;
  let outs = 0;
  for (const p of pieces) {
    const roll = p.def?.roll;
    if (!roll || typeof roll === "number" || roll.from === roll.to) continue;
    // 镜像后渐变方向相反：引入段变成引出段
    const delta = (roll.to - roll.from) * (p.flip ? -1 : 1);
    if (delta > 0) ins += 1;
    else outs += 1;
  }
  if (ins === outs) return [];
  return [
    {
      code: "bank-unpaired",
      level: "warning",
      message:
        ins > outs
          ? `横坡引入段 ${ins} 个、引出段 ${outs} 个：引入段 → 横坡弯道 → 引出段 应成对使用，还缺 ${ins - outs} 个引出段`
          : `横坡引入段 ${ins} 个、引出段 ${outs} 个：引入段 → 横坡弯道 → 引出段 应成对使用，还缺 ${outs - ins} 个引入段`,
    },
  ];
}

/** 渐变横坡在闭合处应当转回水平 */
function checkRoll(pieces: PieceRow[], layout: TrackLayout): Issue[] {
  if (!layout.closure.closed || pieces.length < 2) return [];
  const roll = Math.abs(pieces[pieces.length - 1].exit.roll) % 360;
  const nearest = Math.min(roll, 360 - roll);
  if (nearest <= TURN_STEP) return [];
  return [{ code: "roll-not-level", level: "warning", message: "赛道回到起点时路面没有转回水平" }];
}
