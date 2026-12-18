import { updatePiece } from "../edit";
import { isStartPiece } from "../catalog";
import { TURN_STEP, type FreePose, type Track } from "../model/types";
import { distance, normalizeAngle } from "./math";
import { buildLayout, CLOSE_TOLERANCE, PORT_JOIN_DISTANCE, type PieceLayout, type TrackLayout } from "./layout";
import type { Pose } from "./sample";

/**
 * 赛道自动对齐：把「靠得很近但没接上」的自由摆放模块吸附到最近的端口。
 *
 * 拖动过的模块、以及被旋转后端口偏移的顺序模块，都可能留下肉眼可见的缝隙。
 * 这里按端口位置扫描整条赛道，命中后写入 free 位姿（顺序模块会就此脱离自动续接），
 * 但不碰模块顺序、turn、镜像，也不把已经对准的接缝挪开。
 */

/** 检测范围（厘米）：覆盖肉眼可见但未接上的接缝，小于最短拼接间距，避免误吸到隔了一块的端口 */
export const AUTO_ALIGN_DISTANCE = 60;
/** 已经贴合的判据（厘米）：比校验容差严格，几毫米的缝也要能被一键修掉 */
const ALIGNED_GAP = 0.05;
const ALIGNED_GAP_SQ = ALIGNED_GAP * ALIGNED_GAP;
const PORT_JOIN_DISTANCE_SQ = PORT_JOIN_DISTANCE * PORT_JOIN_DISTANCE;
const PORT_ENDS = ["entry", "exit"] as const;
const withinSq = (ax: number, ay: number, bx: number, by: number, rangeSq: number) => {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy <= rangeSq;
};
/** 允许自动修正的朝向偏差（度）：超过三个旋转步长视为故意转向，不自动改 */
export const AUTO_ALIGN_HEADING = TURN_STEP * 3;

type End = "entry" | "exit";

const isStartId = (defId: unknown): boolean => typeof defId === "string" && isStartPiece(defId);

/** 把「模块下标 + 端口」压成一个数值键，避免热循环里反复拼 `${index}:${end}` 字符串。 */
const endKey = (index: number, end: End) => index * 2 + (end === "exit" ? 1 : 0);

/** 二维整数格分桶：用嵌套数字 Map 代替 `${gx},${gy}` 字符串键，不引入编码碰撞。 */
class GridBuckets<T> {
  private readonly columns = new Map<number, Map<number, T[]>>();

  add(gx: number, gy: number, value: T): void {
    let column = this.columns.get(gx);
    if (!column) {
      column = new Map();
      this.columns.set(gx, column);
    }
    let list = column.get(gy);
    if (!list) {
      list = [];
      column.set(gy, list);
    }
    list.push(value);
  }

  get(gx: number, gy: number): T[] | undefined {
    return this.columns.get(gx)?.get(gy);
  }

  column(gx: number): Map<number, T[]> | undefined {
    return this.columns.get(gx);
  }
}

export interface Misalignment {
  /** 需要移动的模块下标 */
  index: number;
  uid: string;
  /** 移动模块的哪一端去对接 */
  end: End;
  /** 目标模块下标与目标端 */
  targetIndex: number;
  targetEnd: End;
  /** 当前端口间距（厘米）与朝向偏差（度） */
  gap: number;
  headingDiff: number;
  /** 对齐后应写回 free 的位姿 */
  pose: FreePose;
  /** 对齐时必须写死的镜像，避免 autoTurn 在写回后重新翻面 */
  flip: boolean;
}

function portOf(piece: PieceLayout, end: End) {
  return end === "entry" ? piece.entry : piece.exit;
}

export function usablePieceLayout(piece: PieceLayout): boolean {
  if (!piece?.def || !Array.isArray(piece.samples?.outline) || piece.samples.outline.length === 0) return false;
  // 端口坐标/朝向非有限时，网格分桶键变成 NaN，距离比较恒为 false，
  // 会把坏模块当成可对齐对象却永远算不出结果；与损坏布局一致按不可用处理。
  // 缺省端口（外部传入的最小占位对象）沿用既有行为，只在端口存在时校验其数值。
  return [piece.entry, piece.exit].every((port) => !port
    || (Number.isFinite(port.x) && Number.isFinite(port.y) && Number.isFinite(port.heading)));
}

/**
 * 另一端接的是紧随其后、没有 free 的顺序拼接模块时，移动本模块会带着它一起走。
 * 此时静态坐标下「另一端离所有端口都远」并不代表接缝会被拆开。
 */
function followedByNext(pieces: PieceLayout[], index: number, end: End): boolean {
  if (end !== "exit") return false;
  const own = pieces[index];
  const next = pieces[index + 1];
  if (!own || !next || next.piece.free || !usablePieceLayout(next) || !usablePieceLayout(own)) return false;
  return withinSq(own.exit.x, own.exit.y, next.entry.x, next.entry.y, ALIGNED_GAP_SQ)
    && Math.abs(normalizeAngle(own.exit.heading - next.entry.heading)) <= CLOSE_TOLERANCE.heading;
}

/** 同向整块叠在另一个模块上：这是重复摆放，不是端口对接；反向两端互接则允许（两件闭环） */
function stacksAnotherPiece(pieces: PieceLayout[], index: number, entry: { x: number; y: number }, exit: { x: number; y: number }): boolean {
  for (let i = 0; i < pieces.length; i++) {
    const other = pieces[i]!;
    if (other.index === index || !usablePieceLayout(other)) continue;
    if (
      withinSq(entry.x, entry.y, other.entry.x, other.entry.y, PORT_JOIN_DISTANCE_SQ) &&
      withinSq(exit.x, exit.y, other.exit.x, other.exit.y, PORT_JOIN_DISTANCE_SQ)
    ) return true;
  }
  return false;
}

/**
 * 近邻端口是否落在 PORT_JOIN_DISTANCE 内。调用方只与这个阈值比较，
 * 因此用平方距离提前返回，省去开方和对所有端口求最小值。
 */
function anyPortWithin(pieces: PieceLayout[], index: number, point: { x: number; y: number }): boolean {
  const rangeSq = PORT_JOIN_DISTANCE * PORT_JOIN_DISTANCE;
  for (let otherIndex = 0; otherIndex < pieces.length; otherIndex++) {
    const other = pieces[otherIndex]!;
    if (other.index === index || !usablePieceLayout(other)) continue;
    let dx = point.x - other.entry.x;
    let dy = point.y - other.entry.y;
    if (dx * dx + dy * dy <= rangeSq) return true;
    dx = point.x - other.exit.x;
    dy = point.y - other.exit.y;
    if (dx * dx + dy * dy <= rangeSq) return true;
  }
  return false;
}

/**
 * 找出布局里所有「近而未接」的端口，每个模块的每端只保留最合适的一个目标。
 * 结果按间距从小到大排序，供 UI 显示数量、供自动对齐逐处修复。
 */
export function findMisalignments(layout: TrackLayout): Misalignment[] {
  // 布局可能来自外部缓存；模块列表缺失或非数组时读取 length 会抛 TypeError。
  // 与 validateLayout 的口径一致：没有可用模块时按「无需对齐」返回空列表。
  const pieces = layout && Array.isArray(layout.pieces) ? layout.pieces : [];
  const bestByEnd = new Map<number, Misalignment>();
  // 端口按网格分桶：两点间距 ≤ AUTO_ALIGN_DISTANCE 时，格子下标最多相差 1，
  // 因此每个查询端只需检查 3×3 邻域，把逐对扫描从 O(n²) 降到只看附近模块。
  // 候选先按模块去重，heading/镜像与堆叠等判定逻辑保持原样。
  const cellSize = AUTO_ALIGN_DISTANCE;
  const buckets = new GridBuckets<number>();
  for (let pieceIndex = 0; pieceIndex < pieces.length; pieceIndex++) {
    const piece = pieces[pieceIndex]!;
    if (!usablePieceLayout(piece)) continue;
    buckets.add(Math.floor(piece.entry.x / cellSize), Math.floor(piece.entry.y / cellSize), piece.index);
    buckets.add(Math.floor(piece.exit.x / cellSize), Math.floor(piece.exit.y / cellSize), piece.index);
  }
  // 每个端口的「已对齐」状态只依赖静态布局。端口间距 ≤ ALIGNED_GAP 才算对齐，
  // 用 ALIGNED_GAP 作网格边长，命中只在同桶或相邻桶，避免逐个端口扫描全表。
  const alignedBuckets = new GridBuckets<{ index: number; pose: Pose }>();
  for (let pieceIndex = 0; pieceIndex < pieces.length; pieceIndex++) {
    const piece = pieces[pieceIndex]!;
    if (!usablePieceLayout(piece)) continue;
    alignedBuckets.add(
      Math.floor(piece.entry.x / ALIGNED_GAP),
      Math.floor(piece.entry.y / ALIGNED_GAP),
      { index: piece.index, pose: piece.entry },
    );
    alignedBuckets.add(
      Math.floor(piece.exit.x / ALIGNED_GAP),
      Math.floor(piece.exit.y / ALIGNED_GAP),
      { index: piece.index, pose: piece.exit },
    );
  }
  const wellConnectedSet = new Set<number>();
  for (let pieceIndex = 0; pieceIndex < pieces.length; pieceIndex++) {
    const piece = pieces[pieceIndex]!;
    if (!usablePieceLayout(piece)) continue;
    for (let endIndex = 0; endIndex < PORT_ENDS.length; endIndex++) {
      const end = PORT_ENDS[endIndex]!;
      const port = portOf(piece, end);
      const gx = Math.floor(port.x / ALIGNED_GAP);
      const gy = Math.floor(port.y / ALIGNED_GAP);
      let connected = false;
      for (let dx = -1; dx <= 1 && !connected; dx++) {
      const bucketColumn = alignedBuckets.column(gx + dx);
      if (!bucketColumn) continue;
        for (let dy = -1; dy <= 1 && !connected; dy++) {
        const bucket = bucketColumn.get(gy + dy);
          if (!bucket) continue;
          for (let targetIndex = 0; targetIndex < bucket.length; targetIndex++) {
            const target = bucket[targetIndex]!;
            if (target.index === piece.index) continue;
            const headingDiff = Math.abs(normalizeAngle(port.heading - target.pose.heading));
            const facingDiff = Math.min(headingDiff, Math.abs(180 - headingDiff));
            if (
              withinSq(port.x, port.y, target.pose.x, target.pose.y, ALIGNED_GAP_SQ) &&
              facingDiff <= CLOSE_TOLERANCE.heading &&
              Math.abs(port.z - target.pose.z) <= CLOSE_TOLERANCE.height
            ) {
              connected = true;
              break;
            }
          }
        }
      }
      if (connected) wellConnectedSet.add(endKey(piece.index, end));
    }
  }

  // 起点作锚点，但起点不一定是数组第 0 项（截图里弯道在前、Start 在后就是这种情况）。
  // 没有起点时不设锚点，否则第 0 项弯道永远修不了。
  const anchorIndex = pieces.findIndex((piece) => isStartId(piece.piece.defId));
  // 每个端口复用同一个候选集合，逐端口 clear 后重新填充，省去逐端口分配 Set。
  const candidates = new Set<number>();
  for (let ownIndex = 0; ownIndex < pieces.length; ownIndex++) {
    const own = pieces[ownIndex]!;
    if (own.index === anchorIndex || !usablePieceLayout(own)) continue;
    const spanX = own.exit.x - own.entry.x;
    const spanY = own.exit.y - own.entry.y;

    for (let endIndex = 0; endIndex < PORT_ENDS.length; endIndex++) {
      const end = PORT_ENDS[endIndex]!;
      // 已经接好的端不要再挪去追别的端口；否则刚对齐到上一个出口的模块
      // 会立刻被同一个起点的另一个端口拉走
      if (wellConnectedSet.has(endKey(own.index, end))) continue;
      const a = portOf(own, end);
      const otherEnd: End = end === "entry" ? "exit" : "entry";
      // 顺序拼接的模块没有 free，用当前入口位姿扣掉 turn 后作为写回基准；只依赖 own，提到内层循环外。
      const free: FreePose = own.piece.free ?? {
        x: own.entry.x,
        y: own.entry.y,
        heading: normalizeAngle(own.entry.heading - (Number.isFinite(own.piece.turn) ? own.piece.turn : 0)),
      };
      candidates.clear();
      const gx = Math.floor(a.x / cellSize);
      const gy = Math.floor(a.y / cellSize);
      for (let dx = -1; dx <= 1; dx++) {
        const bucketColumn = buckets.column(gx + dx);
        if (!bucketColumn) continue;
        for (let dy = -1; dy <= 1; dy++) {
          const bucket = bucketColumn.get(gy + dy);
          if (!bucket) continue;
          for (let bucketIndex = 0; bucketIndex < bucket.length; bucketIndex++) candidates.add(bucket[bucketIndex]!);
        }
      }

      for (const index of candidates) {
        const other = pieces[index]!;
        if (other.index === own.index || !usablePieceLayout(other)) continue;

        for (let targetEndIndex = 0; targetEndIndex < PORT_ENDS.length; targetEndIndex++) {
          const targetEnd = PORT_ENDS[targetEndIndex]!;
          const b = portOf(other, targetEnd);
          const gap = distance(a.x, a.y, b.x, b.y);
          if (gap <= ALIGNED_GAP || gap > AUTO_ALIGN_DISTANCE) continue;

          // 模块不分头尾：同类端相接时目标朝向要翻 180°，与拖动吸附的规则一致
          const straight = b.heading;
          const flipped = normalizeAngle(b.heading + 180);
          const targetHeading = Math.abs(normalizeAngle(a.heading - straight)) <= Math.abs(normalizeAngle(a.heading - flipped))
            ? straight
            : flipped;
          const headingDiff = Math.abs(normalizeAngle(a.heading - targetHeading));
          if (headingDiff > AUTO_ALIGN_HEADING) continue;

          const angle = normalizeAngle(targetHeading - a.heading);
          const rotateRad = (angle * Math.PI) / 180;
          const rotateCos = Math.cos(rotateRad);
          const rotateSin = Math.sin(rotateRad);
          const dx = spanX * rotateCos - spanY * rotateSin;
          const dy = spanX * rotateSin + spanY * rotateCos;
          const pose: FreePose = {
            x: end === "entry" ? b.x : b.x - dx,
            y: end === "entry" ? b.y : b.y - dy,
            heading: normalizeAngle(free.heading + angle),
          };

          const movedEntry = end === "entry" ? { x: b.x, y: b.y } : { x: pose.x, y: pose.y };
          const movedExit = end === "exit" ? { x: b.x, y: b.y } : { x: pose.x + dx, y: pose.y + dy };
          const movedOther = end === "entry" ? movedExit : movedEntry;

          // 另一端本来已经接好时，不能为了修这端把那端拆开。
          // 但紧随其后的无 free 模块会随本模块整体移动，接缝不会断，不能据此漏报真实缝隙。
          if (
            wellConnectedSet.has(endKey(own.index, otherEnd)) &&
            !followedByNext(pieces, own.index, otherEnd) &&
            !anyPortWithin(pieces, own.index, movedOther)
          ) continue;

          // 同向整块叠在另一个模块上 = 重复摆放，不是接缝
          if (stacksAnotherPiece(pieces, own.index, movedEntry, movedExit)) continue;

          const candidate: Misalignment = {
            index: own.index,
            uid: own.piece.uid,
            end,
            targetIndex: other.index,
            targetEnd,
            gap,
            headingDiff,
            pose,
            flip: own.flip,
          };
          const key = endKey(own.index, end);
          const current = bestByEnd.get(key);
          if (!current || candidate.gap < current.gap - 1e-6 || (Math.abs(candidate.gap - current.gap) <= 1e-6 && candidate.headingDiff < current.headingDiff)) {
            bestByEnd.set(key, candidate);
          }
        }
      }
    }
  }

  // 先修最明显的缝隙；同样明显时修后面的模块，保持起点稳定
  return [...bestByEnd.values()].sort((a, b) => a.gap - b.gap || a.headingDiff - b.headingDiff || b.index - a.index);
}

/** 一次一键对齐的入口：返回新赛道与修复处数 */
export function autoAlignTrack(track: Track): { track: Track; count: number } {
  let next = track;
  let bestTrack = track;
  let bestItems = findMisalignments(buildLayout(track));
  const visited = new Set<string>();
  const limit = Math.max(1, track.pieces.length * 4);

  // 优先接回起点入口：否则一块模块两端都接近端口时，先修入口会把出口推远，
  // 下一步又去修入口，来回抵消，最终那段看上去永远修不好。
  const priority = (layout: ReturnType<typeof buildLayout>, item: Misalignment) => {
    const target = layout.pieces[item.targetIndex];
    if (isStartId(target?.piece.defId) && item.targetEnd === "entry") return 0;
    if (isStartId(target?.piece.defId)) return 1;
    return 2;
  };

  const gapSum = (items: Misalignment[]) => {
    let sum = 0;
    for (let index = 0; index < items.length; index++) sum += items[index]!.gap;
    return sum;
  };
  let bestGapSum = gapSum(bestItems);
  const better = (a: Misalignment[]) =>
    a.length < bestItems.length ||
    (a.length === bestItems.length && gapSum(a) < bestGapSum - 1e-3);
  /** 用量化后的自由位姿标识状态，阻止两块模块互相追逐时陷入死循环 */
  const pieceSignature = (piece: Track["pieces"][number]) => {
    // 自由位姿可能来自未净化的持久化/导入状态；非对象或坐标损坏时按「无有效位姿」处理，
    // 避免 toFixed 抛错中断自动对齐。
    const free = piece.free;
    if (!free || typeof free !== "object") return "-";
    const coord = (value: number) => Number.isFinite(value) ? value.toFixed(2) : "-";
    return `${coord(free.x)},${coord(free.y)},${coord(free.heading)}`;
  };
  const signatureOf = (parts: string[]) => parts.join("|");
  // 每步只有一块模块被 updatePiece 改写，维护逐块签名缓存，候选判重不必重算整条赛道。
  const signatureParts: string[] = new Array(next.pieces.length);
  for (let index = 0; index < next.pieces.length; index++) signatureParts[index] = pieceSignature(next.pieces[index]!);

  for (let step = 0; step < limit; step++) {
    const layout = buildLayout(next);
    const current = findMisalignments(layout);
    if (current.length === 0) {
      bestTrack = next;
      bestItems = current;
      bestGapSum = 0;
      break;
    }
    if (better(current)) {
      bestTrack = next;
      bestItems = current;
      bestGapSum = gapSum(current);
    }
    const sig = signatureOf(signatureParts);
    if (visited.has(sig)) break;
    visited.add(sig);

    // 排序比较器里 priority 会被调用 O(n log n) 次；每项只依赖目标模块，先算好。
    const priorities = new Map<Misalignment, number>();
    for (let itemIndex = 0; itemIndex < current.length; itemIndex++) {
      const item = current[itemIndex]!;
      priorities.set(item, priority(layout, item));
    }
    const candidates = [...current].sort(
      (a, b) => priorities.get(a)! - priorities.get(b)! || a.gap - b.gap || a.headingDiff - b.headingDiff || b.index - a.index,
    );
    let applied = false;
    for (let candidateIndex = 0; candidateIndex < candidates.length; candidateIndex++) {
      const item = candidates[candidateIndex]!;
      // 与拖动吸附一致：写死当前镜像、退出自动转向，避免写回 free 后 flip 被重新解析，
      // 导致对齐后的出口与预览不一致
      const candidate = updatePiece(next, item.uid, { free: item.pose, flip: item.flip, autoTurn: false });
      const after = findMisalignments(buildLayout(candidate));
      // 修复近端会把缝推向下游；同一处物理缝隙还会被两端各报一条。
      // 允许暂时多出一条候选，让连锁修复继续，最终状态由 better() 择优。
      if (after.length > current.length + 1) continue;
      const changedAt = item.index;
      const previousPart = signatureParts[changedAt]!;
      const candidatePart = pieceSignature(candidate.pieces[changedAt]!);
      signatureParts[changedAt] = candidatePart;
      const candidateSig = signatureOf(signatureParts);
      if (visited.has(candidateSig)) {
        signatureParts[changedAt] = previousPart;
        continue;
      }
      // 接受则保留原地更新；signatureParts 与 next 同步。
      next = candidate;
      applied = true;
      break;
    }
    if (!applied) break;
  }

  // count 表示最终赛道实际被改写的模块数；中途尝试后被更优路径替换的写入不能计入，
  // 否则 UI 会报出比实际修复更多的数量。
  let count = 0;
  for (let index = 0; index < bestTrack.pieces.length; index++) {
    const before = track.pieces[index]!;
    const after = bestTrack.pieces[index]!;
    if (
      before.free?.x !== after.free?.x
      || before.free?.y !== after.free?.y
      || before.free?.heading !== after.free?.heading
      || before.flip !== after.flip
      || before.autoTurn !== after.autoTurn
      || before.turn !== after.turn
    ) count += 1;
  }
  return { track: bestTrack, count };
}
