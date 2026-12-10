import type { KLVisualScene } from "@/jiangmen/types";
import { SIM_UNIT_SCALE } from "./colliders";

/**
 * 逐车道三维路径。
 *
 * 平面顺序：按核心 closure.joinedPairs 从起点遍历得到真实行驶顺序
 *   （1111 赛道有自由摆放模块，数组顺序 ≠ 行驶顺序）。
 * 高度与法线：从江门 Canvas 同源 road 面按空间最近邻匹配，
 *   包含坡道、横坡、彩虹拱桥翻顶的真实视觉高度。
 *
 * 只读取渲染场景，不修改江门任何渲染代码。
 */

export interface VisualPathPoint {
  x: number;
  y: number;
  z: number;
  uid: string;
  lane: number;
  /** 路面法线（three.js 世界坐标），翻顶时朝下 */
  normal: [number, number, number];
}

export interface VisualLanePath {
  lane: number;
  points: VisualPathPoint[];
  length: number;
  /** 是否闭合（首尾重合） */
  closed: boolean;
}

export interface PathLayout {
  /** 各模块索引 → uid */
  moduleIds: string[];
  /** 每条车道的逐模块点段（模块索引与 moduleIds 同序） */
  laneSegments: Array<Array<Array<{ x: number; y: number }>>>;
  /** 已连接模块索引对 */
  joinedPairs: Array<[number, number]>;
}

const toWorld = (point: { x: number; y: number; z?: number }): [number, number, number] => [
  point.x * SIM_UNIT_SCALE,
  (point.z ?? 0) * SIM_UNIT_SCALE,
  point.y * SIM_UNIT_SCALE,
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

/** 收集同源 road 面中心点与法线，作为高度查询表 */
function collectSurfaceSamples(scene: KLVisualScene, lane: number, laneCount: number): SurfaceSample[] {
  const samples: SurfaceSample[] = [];
  for (const face of scene.faces || []) {
    if (face.type !== "road") continue;
    const faceLane = face.laneIndex;
    if (faceLane !== lane || lane < 0 || lane >= laneCount) continue;
    if (!face.points || face.points.length < 4) continue;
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
    samples.push({
      x: center[0], z: center[2], y: center[1],
      normal: normalize(cross(forward, lateral)),
      uid: face.moduleId ?? "",
    });
  }
  return samples;
}

/** 空间最近邻：找离车道线点最近的可见路面点 */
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
  return bestDistance < 0.05 ? best : null;
}

/** 按 joinedPairs 从 0 号模块遍历得到行驶顺序（闭合链） */
function travelOrder(layout: PathLayout): number[] {
  const n = layout.moduleIds.length;
  const adjacency = new Map<number, number[]>();
  for (const [a, b] of layout.joinedPairs) {
    adjacency.set(a, [...(adjacency.get(a) ?? []), b]);
    adjacency.set(b, [...(adjacency.get(b) ?? []), a]);
  }
  const visited = new Set<number>([0]);
  const order = [0];
  let current = 0;
  for (let step = 0; step < n + 2; step++) {
    const next = (adjacency.get(current) ?? []).find((index) => !visited.has(index));
    if (next === undefined) break;
    visited.add(next);
    order.push(next);
    current = next;
  }
  // 有孤立模块时补齐
  for (let i = 0; i < n; i++) {
    if (!visited.has(i)) order.push(i);
  }
  return order;
}

/** 构建逐车道三维行驶路径 */
export function buildVisualLanePaths(layout: PathLayout, scene: KLVisualScene, laneCount = 5): VisualLanePath[] {
  const order = travelOrder(layout);
  const paths: VisualLanePath[] = [];
  for (let lane = 0; lane < laneCount; lane++) {
    const samples = collectSurfaceSamples(scene, lane, laneCount);
    const points: VisualPathPoint[] = [];
    let length = 0;
    const laneSegments = layout.laneSegments[lane] ?? [];
    let previous: { x: number; y: number } | null = null;
    for (const moduleIndex of order) {
      let segment = laneSegments[moduleIndex];
      if (!segment || segment.length === 0) continue;
      // 段定向：选择与上一段终点更近的一端作为入口，避免反向模块造成 2.88m 跳变
      if (previous && segment.length > 1) {
        const first = segment[0]!;
        const last = segment[segment.length - 1]!;
        if (Math.hypot(last.x - previous.x, last.y - previous.y) < Math.hypot(first.x - previous.x, first.y - previous.y)) {
          segment = [...segment].reverse();
        }
      }
      const uid = layout.moduleIds[moduleIndex] ?? "";
      for (const point of segment) {
        previous = point;
        const x = point.x * SIM_UNIT_SCALE;
        const z = point.y * SIM_UNIT_SCALE;
        const surface = nearestSurface(samples, x, z);
        const y = surface?.y ?? points.at(-1)?.y ?? 0;
        if (points.length > 0) {
          const previous = points[points.length - 1]!;
          length += Math.hypot(x - previous.x, y - previous.y, z - previous.z);
        }
        points.push({ x, y, z, uid: surface?.uid ?? uid, lane, normal: surface?.normal ?? [0, 1, 0] });
      }
    }
    const first = points[0];
    const last = points.at(-1);
    const closed = !!first && !!last && Math.hypot(first.x - last.x, first.z - last.z) < 0.1;
    paths.push({ lane, points, length, closed });
  }
  return paths;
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
