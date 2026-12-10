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

/** 构建逐车道三维行驶路径：平面取江门车道线，高度取同源路面 */
export function buildVisualLanePaths(kl: KlPathLayout, scene: KLVisualScene, laneCount = 5): VisualLanePath[] {
  // 数组顺序就是拼接顺序（首尾闭合），逐段按上一段终点自动反转即可；
  // joinedPairs 遍历方向不确定，反而会引入 1.44m 跳变。
  const order = kl.moduleIds.map((_, index) => index);
  return Array.from({ length: laneCount }, (_, lane) => {
    const surfaces = collectSurfaceSamples(scene, lane);
    const points: VisualPathPoint[] = [];
    const segments = kl.laneSegments[lane] ?? [];
    for (const moduleIndex of order) {
      let segment = segments[moduleIndex];
      if (!segment || segment.length < 2) continue;
      const uid = kl.moduleIds[moduleIndex] ?? "";
      // 段定向：起点接上一段终点。江门内部坐标换算后比较世界米。
      const previous = points.at(-1);
      if (previous) {
        const first = segment[0]!;
        const last = segment[segment.length - 1]!;
        const forward = Math.hypot(first.x * SIM_UNIT_SCALE - previous.x, first.y * SIM_UNIT_SCALE - previous.z);
        const backward = Math.hypot(last.x * SIM_UNIT_SCALE - previous.x, last.y * SIM_UNIT_SCALE - previous.z);
        if (backward < forward) segment = [...segment].reverse();
      }
      // 高度剖面：核心 surfaces 明确给出 0→拱顶→0，按段内比例插值。
      // 不用最近邻面中心——彩虹拱桥出口的面中心仍在拱顶，会让车下不来。
      const profile = kl.heightProfiles[moduleIndex]?.[lane] ?? [];
      for (let pointIndex = 0; pointIndex < segment.length; pointIndex++) {
        const point = segment[pointIndex]!;
        const x = point.x * SIM_UNIT_SCALE;
        const z = point.y * SIM_UNIT_SCALE;
        const t = segment.length > 1 ? pointIndex / (segment.length - 1) : 0;
        let rawY: number;
        if (profile.length >= 2) {
          const pos = t * (profile.length - 1);
          const lo = Math.floor(pos);
          const hi = Math.min(profile.length - 1, lo + 1);
          rawY = profile[lo]! + (profile[hi]! - profile[lo]!) * (pos - lo);
        } else {
          const surface = nearestSurface(surfaces, x, z);
          rawY = surface?.uid === uid ? surface.y : (points.at(-1)?.y ?? 0);
        }
        const previousPoint = points.at(-1);
        const y = previousPoint && Math.abs(rawY - previousPoint.y) > 0.15 ? previousPoint.y : rawY;
        const previousNormal = previousPoint?.normal ?? [0, 1, 0];
        points.push({ x, y, z, uid, lane, normal: previousNormal });
      }
    }
    // 模块交界真实间隙插入直线过渡点，避免瞬移（视觉上像乱串）
    const smoothed: VisualPathPoint[] = [];
    for (const point of points) {
      const previous = smoothed.at(-1);
      if (previous && previous.uid !== point.uid) {
        const distance = Math.hypot(point.x - previous.x, point.y - previous.y, point.z - previous.z);
        if (distance > 0.1 && distance < 2.5) {
          const steps = Math.ceil(distance / 0.04);
          for (let step = 1; step < steps; step++) {
            const t = step / steps;
            smoothed.push({
              x: previous.x + (point.x - previous.x) * t,
              y: previous.y + (point.y - previous.y) * t,
              z: previous.z + (point.z - previous.z) * t,
              uid: previous.uid, lane, normal: previous.normal,
            });
          }
        }
      }
      smoothed.push(point);
    }
    let length = 0;
    for (let i = 1; i < smoothed.length; i++) {
      const a = smoothed[i - 1]!;
      const b = smoothed[i]!;
      length += Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
    }
    const first = smoothed[0];
    const last = smoothed.at(-1);
    return {
      lane, points: smoothed, length,
      closed: !!first && !!last && Math.hypot(first.x - last.x, first.z - last.z) < 0.2,
    };
  });
}

/** 按弧长取三维路径点 */
export function sampleVisualPath(path: VisualLanePath, distance: number): VisualPathPoint | null {
  if (path.points.length === 0) return null;
  let remaining = Math.max(0, Math.min(distance, path.length));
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
