import { TURN_STEP, type FreePose } from "../model/types";
import { normalizeGridStep } from "../model/grid";
import { normalizeAngle } from "./math";
import { PORT_JOIN_DISTANCE, type PieceLayout, type TrackLayout } from "./layout";
import type { Pose } from "./sample";

/**
 * 自由摆放的吸附：拖动模块时，把它的任意一端吸到其他模块的任意一端。
 * 模块不分头尾——头→尾、头→头、尾→尾都能接；朝向相同或相反（倒转 180°）都算对齐。
 * 两端同时落在可吸附范围内时，两个吸附点都会返回，画布上同时高亮。
 * 附近没有端口时吸到网格上，方便摆得整齐。
 */

/** 端口吸附的范围（厘米），与闭合判定使用同一个连接距离 */
export const SNAP_DISTANCE = PORT_JOIN_DISTANCE;
/** 连接提示范围（厘米）：比吸附范围大，靠近时先显示空心提示环，引导用户精确对齐 */
export const SNAP_HINT_DISTANCE = 18;
/** 朝向相差不超过一个旋转步长（15°）才允许吸附，吸附后朝向完全对齐 */
export const SNAP_HEADING = TURN_STEP;
/** 没有端口可吸时，位置吸附到的网格间距（厘米） */
export const SNAP_GRID = 5;
const ENDS = ["entry", "exit"] as const;

export interface SnapTarget {
  /** 吸附到的端口位置 */
  point: { x: number; y: number };
  /** 吸附的是被拖动模块的哪一端 */
  end: "entry" | "exit";
  /** 吸附到目标模块的哪一端：entry↔exit 为顺接，entry↔entry / exit↔exit 为头头或尾尾相对 */
  otherEnd: "entry" | "exit";
  /** 端口所属模块在序列中的位置 */
  index: number;
  /** 吸附后端点对齐到的朝向（已考虑头头/尾尾相对时的 180° 翻转） */
  heading: number;
  /** 是否真正吸附（false 表示只是在提示范围内，画空心环引导） */
  active: boolean;
}

export interface SnapResult {
  pose: FreePose;
  /** 决定最终位姿的主吸附点，兼容旧调用 */
  target?: SnapTarget;
  /** 本次真正吸附命中的所有端口：两端同时可吸时有两个，用于同时高亮 */
  targets: SnapTarget[];
  /** 提示范围内的所有端口（含未吸附的），用于提前显示连接位置 */
  hints: SnapTarget[];
}

export interface SnapInput {
  /** 被拖动模块在序列中的位置 */
  index: number;
  /** 模块入口处的附加转角，吸附后的朝向要把它扣除 */
  turn: number;
  /** 拖动过程中模块的入口与出口位姿（未吸附） */
  entry: Pose;
  exit: Pose;
}

interface SnapCandidate {
  distance: number;
  target: SnapTarget;
  /** 该端点为对齐端口需要旋转的角度 */
  headingTurn: number;
}

/**
 * 端口分桶只依赖布局与被拖模块下标；拖拽期间两者都不变（moveDrag 复用按下时的 layout），
 * 按 layout 引用缓存，避免每帧重建整条赛道的空间哈希。
 */
const snapBucketsCache = new WeakMap<TrackLayout, Map<number, Map<number, Map<number, PieceLayout[]>>>>();
function snapPortBuckets(layout: TrackLayout, index: number): Map<number, Map<number, PieceLayout[]>> {
  let byIndex = snapBucketsCache.get(layout);
  if (!byIndex) {
    byIndex = new Map();
    snapBucketsCache.set(layout, byIndex);
  }
  const cached = byIndex.get(index);
  if (cached) return cached;

  const portBuckets = new Map<number, Map<number, PieceLayout[]>>();
  for (let pieceIndex = 0; pieceIndex < layout.pieces.length; pieceIndex++) {
    const piece = layout.pieces[pieceIndex]!;
    if (piece.index === index || !piece.def) continue;
    for (let end = 0; end < 2; end++) {
      const pose = end === 0 ? piece.entry : piece.exit;
      // 缓存布局里的端口坐标可能损坏；NaN/Infinity 会让分桶键变成 NaN，
      // 既无法命中邻域又会把坏端口留在桶里，吸附到错误位置。跳过这类端口。
      if (!pose || !Number.isFinite(pose.x) || !Number.isFinite(pose.y)) continue;
      const gx = Math.floor(pose.x / SNAP_HINT_DISTANCE);
      const gy = Math.floor(pose.y / SNAP_HINT_DISTANCE);
      let column = portBuckets.get(gx);
      if (!column) {
        column = new Map();
        portBuckets.set(gx, column);
      }
      let list = column.get(gy);
      if (!list) {
        list = [];
        column.set(gy, list);
      }
      list.push(piece);
    }
  }
  byIndex.set(index, portBuckets);
  return portBuckets;
}

export function snapFreePose(layout: TrackLayout, input: SnapInput, grid = SNAP_GRID): SnapResult {
  const safeGrid = Number.isFinite(grid) && grid > 0 ? normalizeGridStep(grid) : 0;
  // 拖动输入可能来自外部回放或未净化的状态；端口对象缺失时直接读字段会抛 TypeError。
  // 与坐标非有限一致，按原点、水平朝向处理，保证吸附结果有限可用。
  const source = input && typeof input === "object" ? input : null;
  const index = Number.isFinite(source?.index) ? source!.index : -1;
  const turn = Number.isFinite(source?.turn) ? source!.turn : 0;
  // 拖动位姿来自指针换算；非有限坐标/朝向会让分桶键、距离比较和最终位姿变成 NaN。
  // 无法可靠计算时按原点、水平朝向处理，保证吸附结果始终是有限、可用的位姿。
  const finite = (value: number) => (Number.isFinite(value) ? value : 0);
  const entryPose = source?.entry && typeof source.entry === "object" ? source.entry : null;
  const exitPose = source?.exit && typeof source.exit === "object" ? source.exit : null;
  const entry: Pose = {
    ...entryPose,
    x: finite(entryPose?.x ?? 0),
    y: finite(entryPose?.y ?? 0),
    heading: normalizeAngle(entryPose?.heading ?? 0),
    z: finite(entryPose?.z ?? 0),
    roll: finite(entryPose?.roll ?? 0),
  };
  const exit: Pose = {
    ...exitPose,
    x: finite(exitPose?.x ?? 0),
    y: finite(exitPose?.y ?? 0),
    heading: normalizeAngle(exitPose?.heading ?? 0),
    z: finite(exitPose?.z ?? 0),
    roll: finite(exitPose?.roll ?? 0),
  };
  const candidates: SnapCandidate[] = [];
  const hints: SnapTarget[] = [];

  const own = (end: "entry" | "exit") => (end === "entry" ? entry : exit);

  // 端口按提示范围分桶：两个端口距离 ≤ SNAP_HINT_DISTANCE 时必在相邻桶，
  // 每个查询端只需检查 3×3 邻域；分桶按布局+下标缓存，拖动时无需每帧重建。
  const portBuckets = snapPortBuckets(layout, index);

  const consider = (distance: number, end: "entry" | "exit", other: PieceLayout, otherEnd: "entry" | "exit") => {
    const port = otherEnd === "entry" ? other.entry : other.exit;
    const ownHeading = own(end).heading;
    // 同类端相接（头头/尾尾）时两个模块面对面，朝向相差 180°；异类端相接（头尾）时朝向相同。
    // 不分头尾：两种朝向都允许，取偏差小的那个作为对齐目标。
    const straight = port.heading;
    const flipped = normalizeAngle(port.heading + 180);
    const straightDiff = Math.abs(normalizeAngle(ownHeading - straight));
    const flippedDiff = Math.abs(normalizeAngle(ownHeading - flipped));
    const diff = Math.min(straightDiff, flippedDiff);
    const heading = straightDiff <= flippedDiff ? straight : flipped;
    // 朝向完全对不上时不提示也不吸附，避免把模块吸到一个方向截然不同的端口上
    if (diff > SNAP_HEADING) return;
    const active = distance <= SNAP_DISTANCE;
    const target: SnapTarget = { point: { x: port.x, y: port.y }, end, otherEnd, index: other.index, heading, active };
    if (active) candidates.push({ distance, headingTurn: normalizeAngle(heading - ownHeading), target });
    else hints.push(target);
  };

  const nearby = new Set<PieceLayout>();
  for (let endIndex = 0; endIndex < ENDS.length; endIndex++) {
    const end = ENDS[endIndex]!;
    const point = own(end);
    const gx = Math.floor(point.x / SNAP_HINT_DISTANCE);
    const gy = Math.floor(point.y / SNAP_HINT_DISTANCE);
    nearby.clear();
    for (let dx = -1; dx <= 1; dx++) {
      const column = portBuckets.get(gx + dx);
      if (!column) continue;
      for (let dy = -1; dy <= 1; dy++) {
        const bucket = column.get(gy + dy);
        if (!bucket) continue;
        for (let pieceIndex = 0; pieceIndex < bucket.length; pieceIndex++) nearby.add(bucket[pieceIndex]!);
      }
    }
    // 被拖模块的当前端 × 近邻模块的两端：头头、头尾、尾头、尾尾都能吸
    for (const other of nearby) {
      for (let otherEndIndex = 0; otherEndIndex < ENDS.length; otherEndIndex++) {
        const otherEnd = ENDS[otherEndIndex]!;
        const port = otherEnd === "entry" ? other.entry : other.exit;
        const distance = Math.hypot(point.x - port.x, point.y - port.y);
        // 提示范围比吸附范围大：靠近时先显示空心提示环，让用户知道这里能接
        if (distance <= SNAP_HINT_DISTANCE) consider(distance, end, other, otherEnd);
      }
    }
  }

  if (candidates.length > 0) {
    // 主吸附点取距离最近的，它决定最终位姿；其余命中也返回用于同时高亮
    candidates.sort((a, b) => a.distance - b.distance);
    const best = candidates[0]!;
    const angle = (best.headingTurn * Math.PI) / 180;
    // 模块先旋转到与端口一致再平移；entry→exit 向量也要跟着旋转，弯道才不会吸偏
    const dx = exit.x - entry.x;
    const dy = exit.y - entry.y;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const rotatedDx = dx * cos - dy * sin;
    const rotatedDy = dx * sin + dy * cos;
    const fromExit = best.target.end === "exit";
    const targets: SnapTarget[] = new Array(candidates.length);
    for (let index = 0; index < candidates.length; index++) targets[index] = candidates[index]!.target;
    return {
      // 吸附后模块整体平移到端口上并转到对齐朝向；turn 仍叠加在入口
      pose: {
        x: best.target.point.x - (fromExit ? rotatedDx : 0),
        y: best.target.point.y - (fromExit ? rotatedDy : 0),
        heading: normalizeAngle(entry.heading + best.headingTurn - turn),
      },
      target: best.target,
      targets,
      hints,
    };
  }

  const snap = (value: number) => (safeGrid > 0 ? Math.round(value / safeGrid) * safeGrid : value);
  return { pose: { x: snap(entry.x), y: snap(entry.y), heading: normalizeAngle(entry.heading - turn) }, targets: [], hints };
}
