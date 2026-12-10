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

export function cacheVisualPaths(coreLayout: import("@/core/geom").TrackLayout, klLayout: KLLayout, scene: KLVisualScene, lane: number): void {
  cachedPaths = buildVisualLanePaths({
    moduleIds: klLayout.modules.map((module) => module.id),
    laneSegments: Array.from({ length: 5 }, (_, index) =>
      klLayout.lanes.find((entry) => entry.index === index)?.segments as Array<Array<{ x: number; y: number }>> ?? []),
    joinedPairs: coreLayout.closure.joinedPairs,
    // 核心 surfaces 的高度剖面（mm → m），按模块 × 车道
    heightProfiles: coreLayout.pieces.map((piece) =>
      Array.from({ length: 5 }, (_, lane) => {
        const surface = piece.samples.surfaces?.find((entry) => entry.lane === lane);
        const line = surface?.centerline ?? piece.samples.centerline;
        return line.map((sample) => (sample.z ?? 0) / 1000);
      }),
    ),
  }, scene);

  cachedLane = Math.max(0, Math.min(4, lane));
}

export function currentLane(): number {
  return cachedLane;
}

export function setCurrentLane(lane: number): void {
  cachedLane = Math.max(0, Math.min(4, lane));
}

/** 闭环弧长回绕，负数距离也落在同一圈内 */
const wrapDistance = (distance: number, total: number): number => ((distance % total) + total) % total;

/** 取相邻车道中心线在当前进度的横向偏移，用于平滑换道 */
export function laneOffsetAt(fromLane: number, toLane: number, distance: number): [number, number] {
  const a = cachedPaths[fromLane];
  const b = cachedPaths[toLane];
  if (!a || !b || a.points.length === 0 || b.points.length === 0) return [0, 0];
  const totalA = Math.max(0.001, a.length);
  const totalB = Math.max(0.001, b.length);
  const pa = sampleVisualPath(a, wrapDistance(distance, totalA));
  const pb = sampleVisualPath(b, wrapDistance(distance, totalB));
  if (!pa || !pb) return [0, 0];
  return [pb.x - pa.x, pb.z - pa.z];
}


/**
 * 按弧长采样：distance 单位是米，与物理速度一致。
 * 路径连续，循环时回到起点是完整的。
 */
export function sampleCurrentPath(distance: number): VisualPathPoint | null {
  const path = cachedPaths[cachedLane];
  if (!path || path.points.length === 0) return null;
  const total = Math.max(0.001, path.length);
  // 闭合赛道取模循环，车始终朝一个方向，不会到终点掉头
  return sampleVisualPath(path, wrapDistance(distance, total));
}

export function currentPathLength(): number {
  return cachedPaths[cachedLane]?.length ?? 0;
}

/** 换道过渡状态：模块级，React Compiler 不会缓存 */
export const laneTransition = {
  active: false,
  from: 2,
  to: 2,
  t: 0,
  duration: 0.8,
  /** 过渡期间车的实际插值位置（米），用于连切换道时从当前位置继续 */
  x: 0,
  z: 0,
};

/** 重置换道状态：reset 时调用，避免旧过渡把新车拉偏 */
export function resetLaneTransition(): void {
  laneTransition.active = false;
  laneTransition.from = 2;
  laneTransition.to = 2;
  laneTransition.t = 0;
  laneTransition.x = 0;
  laneTransition.z = 0;
}

/**
 * 按指定车道采样【与当前进度对应的同一位置】。
 *
 * 关键：各车道路径长度不同（换道器内路径长短不一，1111 实测 42.7~47.9m），
 * 直接用同一弧长采样会落到赛道的不同位置。必须先按当前车道长度归一化成
 * 进度 t，再映射到目标车道长度。
 */
export function sampleLane(lane: number, distance: number, sourceLane = cachedLane): VisualPathPoint | null {
  const path = cachedPaths[lane];
  if (!path || path.length === 0) return null;
  const source = cachedPaths[sourceLane];
  if (!source || source.length === 0) return sampleVisualPath(path, wrapDistance(distance, path.length));
  const t = wrapDistance(distance, source.length) / source.length;
  return sampleVisualPath(path, t * path.length);
}

/** 每帧实时位姿：由物理车直接写入，相机逐帧读取，避免 store 100ms 节流导致的阶梯跟随 */
export const livePose = {
  x: 0, y: 0, z: 0,
  qx: 0, qy: 0, qz: 1, qw: 0,
  speed: 0,
  ready: false,
};
