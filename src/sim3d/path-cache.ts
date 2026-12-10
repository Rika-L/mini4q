import type { KLVisualScene } from "@/jiangmen/types";
import { buildVisualLanePaths, sampleVisualPath, type VisualLanePath, type VisualPathPoint } from "./visual-path";

/**
 * 三维车道路径的模块级单例缓存。
 *
 * React Compiler 会缓存 useFrame/effect 闭包里的对象 prop，
 * 因此把从场景提取的三维路径放在这里，由渲染循环直接读取最新值。
 */
let cachedPaths: VisualLanePath[] = [];
let cachedLane = 2;

export function cacheVisualPaths(scene: KLVisualScene, lane: number): void {
  cachedPaths = buildVisualLanePaths(scene);
  cachedLane = Math.max(0, Math.min(4, lane));
}

export function currentLane(): number {
  return cachedLane;
}

export function setCurrentLane(lane: number): void {
  cachedLane = Math.max(0, Math.min(4, lane));
}

/** 按当前车道与行进距离采样路面点 */
export function sampleCurrentPath(distance: number): VisualPathPoint | null {
  const path = cachedPaths[cachedLane];
  if (!path || path.length === 0) return null;
  // 该路径只覆盖当前车道的一段，循环播放
  const looped = path.length > 0 ? distance % path.length : 0;
  return sampleVisualPath(path, looped);
}

export function currentPathLength(): number {
  return cachedPaths[cachedLane]?.length ?? 0;
}
