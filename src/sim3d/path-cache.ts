import type { KLLayout, KLVisualScene } from "@/jiangmen/types";
import { buildVisualLanePaths, sampleVisualPath, type VisualLanePath, type VisualPathPoint } from "./visual-path";

/**
 * 三维车道路径的模块级单例缓存。
 *
 * React Compiler 会缓存 useFrame/effect 闭包里的对象 prop，
 * 因此把从场景提取的三维路径放在这里，由渲染循环直接读取最新值。
 */
let cachedPaths: VisualLanePath[] = [];
let cachedLane = 2;

export function cacheVisualPaths(layout: KLLayout, scene: KLVisualScene, lane: number): void {
  cachedPaths = buildVisualLanePaths(layout, scene);
  cachedLane = Math.max(0, Math.min(4, lane));
}

export function currentLane(): number {
  return cachedLane;
}

export function setCurrentLane(lane: number): void {
  cachedLane = Math.max(0, Math.min(4, lane));
}

/**
 * 按弧长采样：distance 单位是米，与物理速度一致。
 * 路径连续，循环时回到起点是完整的。
 */
export function sampleCurrentPath(distance: number): VisualPathPoint | null {
  const path = cachedPaths[cachedLane];
  if (!path || path.points.length === 0) return null;
  const total = Math.max(0.001, path.length);
  // 三角波：到段尾反向行驶，位置连续无瞬移
  const cycle = distance % (total * 2);
  const sample = cycle <= total ? cycle : total * 2 - cycle;
  return sampleVisualPath(path, sample);
}

export function currentPathLength(): number {
  return cachedPaths[cachedLane]?.length ?? 0;
}
