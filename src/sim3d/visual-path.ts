import type { KLVisualScene } from "@/jiangmen/types";
import { SIM_UNIT_SCALE } from "./colliders";

/**
 * 逐车道三维路径：平面位置与顺序取 KLLayout.lanes（内核已按拼接顺序连续），
 * 高度取江门 Canvas 同源 road 面（含坡道、横坡、彩虹拱桥的真实视觉高度）。
 *
 * 高度按世界坐标最近邻匹配到可见路面，不依赖 uid/段索引假设。
 * 不修改江门任何渲染代码，只读取场景数据。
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

/** 收集同源 road 面的中心点与法线，作为高度查询表 */
function collectSurfaceSamples(scene: KLVisualScene, lane: number, laneCount: number): SurfaceSample[] {
  const samples: SurfaceSample[] = [];
  for (const face of scene.faces || []) {
    if (face.type !== "road") continue;
    const faceLane = face.laneIndex;
    if (faceLane == null || faceLane < 0 || faceLane >= laneCount) continue;
    if (!face.points || face.points.length < 4) continue;
    // 只取当前车道及相邻车道，避免跨车道误匹配（彩虹换道器各车道高度差很大）
    if (Math.abs(faceLane - lane) > 0) continue;
    const leftFrom = toWorld(face.points[0]!);
    const leftTo = toWorld(face.points[1]!);
    const rightTo = toWorld(face.points[2]!);
    const rightFrom = toWorld(face.points[3]!);
    const center: [number, number, number] = [
      (leftFrom[0] + leftTo[0] + rightTo[0] + rightFrom[0]) / 4,
      (leftFrom[1] + leftTo[1] + rightTo[1] + rightFrom[1]) / 4,
      (leftFrom[2] + leftTo[2] + rightTo[2] + rightFrom[2]) / 4,
    ];
    const forward: [number, number, number] = [
      (leftTo[0] + rightTo[0]) / 2 - (leftFrom[0] + rightFrom[0]) / 2,
      (leftTo[1] + rightTo[1]) / 2 - (leftFrom[1] + rightFrom[1]) / 2,
      (leftTo[2] + rightTo[2]) / 2 - (leftFrom[2] + rightFrom[2]) / 2,
    ];
    const lateral: [number, number, number] = [
      rightFrom[0] - leftFrom[0], rightFrom[1] - leftFrom[1], rightFrom[2] - leftFrom[2],
    ];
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
  return bestDistance < 0.05 ? best : null; // 5 cm 内才算匹配
}

/**
 * 构建逐车道三维路径。
 * 平面点来自内核车道线，顺序连续；高度来自同源可见路面最近点。
 */
export function buildVisualLanePaths(
  layout: { lanes: Array<{ index: number; points: Array<{ x: number; y: number }> }> },
  scene: KLVisualScene,
  laneCount = 5,
): VisualLanePath[] {
  const paths: VisualLanePath[] = [];
  for (let lane = 0; lane < laneCount; lane++) {
    const samples = collectSurfaceSamples(scene, lane, laneCount);
    const laneEntry = layout.lanes.find((entry) => entry.index === lane);
    const source = laneEntry?.points ?? [];
    // 先按空间连续性切分为若干段：内核车道线会把自由摆放的断开模块也串起来，
    // 直接跑整条会在断口处瞬移。只保留最长连续段。
    const segments: VisualPathPoint[][] = [];
    let current: VisualPathPoint[] = [];
    let previousX = 0;
    let previousZ = 0;
    for (const point of source) {
      const x = point.x * SIM_UNIT_SCALE;
      const z = point.y * SIM_UNIT_SCALE;
      if (current.length > 0 && Math.hypot(x - previousX, z - previousZ) > 0.25) {
        if (current.length > 10) segments.push(current);
        current = [];
      }
      const surface = nearestSurface(samples, x, z);
      const lastY = current.at(-1)?.y ?? 0;
      const rawY = surface?.y ?? lastY;
      const y = current.length > 0 && Math.abs(rawY - lastY) > 0.25 ? lastY : rawY;
      current.push({ x, y, z, uid: surface?.uid ?? "", lane, normal: surface?.normal ?? [0, 1, 0] });
      previousX = x;
      previousZ = z;
    }
    if (current.length > 10) segments.push(current);
    const points = segments.sort((a, b) => b.length - a.length)[0] ?? [];
    let length = 0;
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1]!;
      const b = points[i]!;
      length += Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
    }
    paths.push({ lane, points, length });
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
