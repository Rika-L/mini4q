import type { KLVisualScene } from "@/jiangmen/types";
import { SIM_UNIT_SCALE } from "./colliders";

/**
 * 逐车道三维行驶路径。
 *
 * 权威数据源：核心几何内核的 PieceSamples（按数组拼接顺序生成、逐车道、含高度）。
 * 江门 Canvas 同源场景仅用于校准可见路面高度（坡道/彩虹拱桥），
 * 通过空间最近邻把核心剖面高度替换成可见路面高度。
 * 不再使用江门 KLLayout 的车道线点段——它在自由摆放模块间顺序混乱。
 */

export interface VisualPathPoint {
  x: number;
  y: number;
  z: number;
  uid: string;
  lane: number;
  normal: [number, number, number];
}

export interface VisualLanePath {
  lane: number;
  points: VisualPathPoint[];
  length: number;
  closed: boolean;
}

const toWorld = (point: { x: number; y: number; z?: number }): [number, number, number] => [
  point.x * 0.01,
  (point.z ?? 0) * 0.01,
  point.y * 0.01,
];

function cross(a: [number, number, number], b: [number, number, number]): [number, number, number] {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

function normalize(v: [number, number, number]): [number, number, number] {
  const length = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / length, v[1] / length, v[2] / length];
}

interface SurfaceSample {
  x: number;
  z: number;
  y: number;
  normal: [number, number, number];
  uid: string;
}

function collectSurfaceSamples(scene: KLVisualScene, lane: number): SurfaceSample[] {
  const samples: SurfaceSample[] = [];
  for (const face of scene.faces || []) {
    if (face.type !== "road" || !face.points || face.points.length < 4) continue;
    if (face.laneIndex !== lane) continue;
    const lf = toWorld(face.points[0]!);
    const lt = toWorld(face.points[1]!);
    const rt = toWorld(face.points[2]!);
    const rf = toWorld(face.points[3]!);
    const center: [number, number, number] = [
      (lf[0] + lt[0] + rt[0] + rf[0]) / 4,
      (lf[1] + lt[1] + rt[1] + rf[1]) / 4,
      (lf[2] + lt[2] + rt[2] + rf[2]) / 4,
    ];
    const forward: [number, number, number] = [
      (lt[0] + rt[0]) / 2 - (lf[0] + rf[0]) / 2,
      (lt[1] + rt[1]) / 2 - (lf[1] + rf[1]) / 2,
      (lt[2] + rt[2]) / 2 - (lf[2] + rf[2]) / 2,
    ];
    const lateral: [number, number, number] = [rf[0] - lf[0], rf[1] - lf[1], rf[2] - lf[2]];
    samples.push({ x: center[0], z: center[2], y: center[1], normal: normalize(cross(forward, lateral)), uid: face.moduleId ?? "" });
  }
  return samples;
}

function nearestSurface(samples: SurfaceSample[], x: number, z: number): SurfaceSample | null {
  let best: SurfaceSample | null = null;
  let bestDistance = Infinity;
  for (const sample of samples) {
    const distance = (sample.x - x) ** 2 + (sample.z - z) ** 2;
    if (distance < bestDistance) {
      bestDistance = distance;
      best = sample;
    }
  }
  return bestDistance < 0.08 ** 2 ? best : null;
}

/** 江门求解后的布局：车道线点与可见路面对齐 */
export interface KlPathLayout {
  /** 与 pieces 同序的模块 uid */
  moduleIds: string[];
  /** 每条车道的逐模块点段（江门内部单位） */
  laneSegments: Array<Array<Array<{ x: number; y: number }>>>;
  /** 已连接模块索引对，用于重建行驶顺序 */
  joinedPairs: Array<[number, number]>;
  /** 各模块各车道的高度剖面（米），按段内比例 0～1 索引 */
  heightProfiles: Array<Array<number[]>>;
}

const BRIDGE_STEP = 0.04;
/** 江门内部 0.1 单位 = 1mm，小于此值的抖动点不参与行驶方向 */
const MIN_SEGMENT_STEP = 0.1;
/** 世界坐标 1mm，消除采样残差造成的零长度/锯齿点 */
const MIN_WORLD_STEP = 0.001;

interface SanitizedPoint {
  point: { x: number; y: number };
  /** 原始段内下标，用于高度剖面插值 */
  index: number;
}

/**
 * 江门段点不是干净的折线：复杂模块会出现连续重复点，以及相邻两步夹角 180° 的锯齿。
 * 车头朝向取自实际位移（见 physics-vehicle），这些点会让车在模块内部折返；
 * 这里按“只保留向前推进的点”清洗，方向与模块 entry/exit 无关，纯粹按几何连续性。
 */
function sanitizeSegment(segment: Array<{ x: number; y: number }>): SanitizedPoint[] {
  // 先去掉连续重复点，保留原始下标供高度剖面插值。
  const deduped: SanitizedPoint[] = [];
  for (let index = 0; index < segment.length; index++) {
    const point = segment[index]!;
    const previous = deduped.at(-1)?.point;
    if (previous && Math.hypot(point.x - previous.x, point.y - previous.y) < MIN_SEGMENT_STEP) continue;
    deduped.push({ point, index });
  }
  if (deduped.length < 2) return deduped;

  // 以整段首尾连线为“净前进方向”：数字弯的第一点会先向反方向退 1cm，
  // 只靠相邻点贪心会把后续所有真正前进的点都误删，整段只剩 2 个点。
  const first = deduped[0]!.point;
  const last = deduped[deduped.length - 1]!.point;
  const net: [number, number] = [last.x - first.x, last.y - first.y];
  const hasNet = Math.hypot(net[0], net[1]) >= MIN_SEGMENT_STEP;
  const aligned: SanitizedPoint[] = [];
  for (const entry of deduped) {
    if (aligned.length === 0) {
      aligned.push(entry);
      continue;
    }
    const previous = aligned[aligned.length - 1]!.point;
    const step: [number, number] = [entry.point.x - previous.x, entry.point.y - previous.y];
    if (hasNet && step[0] * net[0] + step[1] * net[1] < 0) continue;
    aligned.push(entry);
  }

  // 再剔除局部 180° 锯齿，方向与模块 entry/exit 无关。
  const cleaned: SanitizedPoint[] = [];
  let lastStep: [number, number] | null = null;
  for (const entry of aligned) {
    if (cleaned.length > 0) {
      const previous = cleaned[cleaned.length - 1]!.point;
      const step: [number, number] = [entry.point.x - previous.x, entry.point.y - previous.y];
      if (lastStep && lastStep[0] * step[0] + lastStep[1] * step[1] < 0) continue;
      lastStep = step;
    }
    cleaned.push(entry);
  }
  // 首尾端点承载高度剖面的 0%/100%，必须保留，否则彩虹拱桥下不来。
  if (cleaned[0]!.index !== deduped[0]!.index) cleaned.unshift(deduped[0]!);
  if (cleaned.at(-1)!.index !== deduped.at(-1)!.index) cleaned.push(deduped.at(-1)!);
  // 端点回填可能产生一个越过终点又退回的抖动点；只删中间点，端点必须保留。
  for (let i = 1; i < cleaned.length - 1;) {
    const a = cleaned[i - 1]!.point;
    const b = cleaned[i]!.point;
    const c = cleaned[i + 1]!.point;
    const step1: [number, number] = [b.x - a.x, b.y - a.y];
    const step2: [number, number] = [c.x - b.x, c.y - b.y];
    if (step1[0] * step2[0] + step1[1] * step2[1] < 0) cleaned.splice(i, 1);
    else i++;
  }
  return cleaned;
}

function appendBridge(points: VisualPathPoint[], from: VisualPathPoint, to: VisualPathPoint, lane: number, includeTo: boolean): void {
  const distance = Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z);
  if (distance < 1e-6) return;
  // 至少拆成两段，避免首尾高度差被当成一步瞬移。
  const steps = Math.max(2, Math.ceil(distance / BRIDGE_STEP));
  for (let step = 1; step < steps; step++) {
    const t = step / steps;
    points.push({
      x: from.x + (to.x - from.x) * t,
      y: from.y + (to.y - from.y) * t,
      z: from.z + (to.z - from.z) * t,
      uid: from.uid,
      lane,
      normal: from.normal,
    });
  }
  if (includeTo) points.push(to);
}

/** 最后一道清理：去掉零长度点；折返点已在段清洗阶段按几何方向剔除 */
function dedupePoints(points: VisualPathPoint[]): VisualPathPoint[] {
  const unique: VisualPathPoint[] = [];
  for (const point of points) {
    const previous = unique.at(-1);
    if (previous && Math.hypot(point.x - previous.x, point.y - previous.y, point.z - previous.z) < MIN_WORLD_STEP) continue;
    unique.push(point);
  }
  return unique;
}

/** 构建逐车道三维行驶路径：平面取江门车道线，高度取核心 surfaces 剖面 */
export function buildVisualLanePaths(kl: KlPathLayout, scene: KLVisualScene, laneCount = 5): VisualLanePath[] {
  // 数组顺序就是拼接顺序（首尾闭合），逐段按上一段终点自动反转即可；
  // joinedPairs 遍历方向不确定，会引入 1.44m 跳变，且不该改变车的行驶方向。
  const order = kl.moduleIds.map((_, index) => index);
  return Array.from({ length: laneCount }, (_, lane) => {
    const surfaces = collectSurfaceSamples(scene, lane);
    const points: VisualPathPoint[] = [];
    const segments = kl.laneSegments[lane] ?? [];
    for (const moduleIndex of order) {
      const rawSegment = segments[moduleIndex];
      if (!rawSegment || rawSegment.length < 2) continue;
      const uid = kl.moduleIds[moduleIndex] ?? "";
      // 段定向：起点接上一段终点。江门内部坐标换算后比较世界米。
      const previous = points.at(-1);
      let reverse = false;
      if (previous) {
        const first = rawSegment[0]!;
        const last = rawSegment[rawSegment.length - 1]!;
        const forward = Math.hypot(first.x * SIM_UNIT_SCALE - previous.x, first.y * SIM_UNIT_SCALE - previous.z);
        const backward = Math.hypot(last.x * SIM_UNIT_SCALE - previous.x, last.y * SIM_UNIT_SCALE - previous.z);
        reverse = backward < forward;
      }
      const segment = reverse ? [...rawSegment].reverse() : rawSegment;
      const cleaned = sanitizeSegment(segment);
      if (cleaned.length < 2) continue;
      // 高度剖面：核心 surfaces 明确给出 0→拱顶→0，按段内比例插值。
      // 不用最近邻面中心——彩虹拱桥出口的面中心仍在拱顶，会让车下不来。
      // 高度剖面按核心 surfaces 的段内顺序索引，不随 entry/exit 翻转。
      const profile = kl.heightProfiles[moduleIndex]?.[lane] ?? [];
      const addPoint = (current: SanitizedPoint): void => {
        const before = points.at(-1);
        const currentPoint: VisualPathPoint = {
          x: current.point.x * SIM_UNIT_SCALE,
          z: current.point.y * SIM_UNIT_SCALE,
          y: before?.y ?? 0,
          uid,
          lane,
          normal: before?.normal ?? [0, 1, 0],
        };
        const t = segment.length > 1 ? current.index / (segment.length - 1) : 0;
        let rawY: number;
        if (profile.length >= 2) {
          const pos = t * (profile.length - 1);
          const lo = Math.min(profile.length - 1, Math.max(0, Math.floor(pos)));
          const hi = Math.min(profile.length - 1, lo + 1);
          rawY = profile[lo]! + (profile[hi]! - profile[lo]!) * (pos - lo);
        } else {
          const surface = nearestSurface(surfaces, currentPoint.x, currentPoint.z);
          rawY = surface?.uid === uid ? surface.y : (before?.y ?? 0);
        }
        // 只在跨模块时防突变；同一模块内必须允许彩虹拱桥连续爬升，
        // 否则清洗掉中间点后每个剖面台阶都 >0.15m，会被逐级夹平到地面。
        const crossingModule = before && before.uid !== uid;
        currentPoint.y = crossingModule && Math.abs(rawY - before.y) > 0.15 ? before.y : rawY;
        // 江门段首尾也会重合；保留零长度点会让采样停在同一位置，车头朝向抖动。
        const distance = before
          ? Math.hypot(currentPoint.x - before.x, currentPoint.y - before.y, currentPoint.z - before.z)
          : 0;
        if (before && distance < MIN_WORLD_STEP) return;
        // 模块交界与段内断口统一补线性过渡点：不仅限于 uid 变化，
        // 螺旋迷宫 35 号模块内部原本就有 0.374m 的单步跳变。
        if (before && distance > BRIDGE_STEP * 2) appendBridge(points, before, currentPoint, lane, false);
        // 上一步若是毫米级回摆，删掉它再续接，避免车头在模块交界瞬间反向。
        const tail = points.at(-1);
        const beforeTail = points.at(-2);
        if (tail && beforeTail) {
          const s1: [number, number] = [tail.x - beforeTail.x, tail.z - beforeTail.z];
          const s2: [number, number] = [currentPoint.x - tail.x, currentPoint.z - tail.z];
          const l1 = Math.hypot(s1[0], s1[1]);
          const l2 = Math.hypot(s2[0], s2[1]);
          // 螺旋迷宫的回折步可达 3~5cm，放宽到 6cm；仍要求方向反转>120°才删
          if (l1 > 1e-6 && l1 < 0.06 && l2 > 1e-6 && (s1[0] * s2[0] + s1[1] * s2[1]) / (l1 * l2) < -0.5) points.pop();
        }
        points.push(currentPoint);
      };
      for (const current of cleaned) addPoint(current);
    }
    const forward = dedupePoints(points);
    if (forward.length === 0) return { lane, points: forward, length: 0, closed: false };
    // 闭环最后一段补回到起点：云端阶梯首尾有 0.30m 高度差，取模回到起点会瞬移。
    const first = forward[0]!;
    const last = forward[forward.length - 1]!;
    appendBridge(forward, last, first, lane, true);
    let length = 0;
    for (let i = 1; i < forward.length; i++) {
      const a = forward[i - 1]!;
      const b = forward[i]!;
      length += Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
    }
    return { lane, points: forward, length, closed: true };
  });
}

/** 按弧长取三维路径点（闭环取模，负距离也回绕） */
export function sampleVisualPath(path: VisualLanePath, distance: number): VisualPathPoint | null {
  if (path.points.length === 0 || path.length <= 0) return null;
  const span = path.length;
  let remaining = ((distance % span) + span) % span;
  for (let i = 1; i < path.points.length; i++) {
    const a = path.points[i - 1]!;
    const b = path.points[i]!;
    const segment = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
    if (remaining <= segment || i === path.points.length - 1) {
      const t = segment > 1e-9 ? remaining / segment : 0;
      return {
        x: a.x + (b.x - a.x) * t,
        y: a.y + (b.y - a.y) * t,
        z: a.z + (b.z - a.z) * t,
        uid: t < 0.5 ? a.uid : b.uid,
        lane: a.lane,
        normal: [
          a.normal[0] + (b.normal[0] - a.normal[0]) * t,
          a.normal[1] + (b.normal[1] - a.normal[1]) * t,
          a.normal[2] + (b.normal[2] - a.normal[2]) * t,
        ],
      };
    }
    remaining -= segment;
  }
  return path.points[0]!;
}
