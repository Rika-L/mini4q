import type { KLLayout } from "@/jiangmen/types";
import { SIM_UNIT_SCALE } from "./colliders";

/**
 * 车道线引导：迷你四驱车没有转向系统，靠导轮贴墙被动转向。
 * 为让车沿赛道行驶又不完全锁死，用最近车道点的前方切线作为目标朝向，
 * 只做温和的角速度修正；碰撞、腾空、翻滚仍由 Rapier 刚体决定。
 */
export interface GuideSample {
  x: number;
  z: number;
  yaw: number;
}

export interface TrackGuide {
  samples: GuideSample[];
  /** 累计弧长（米） */
  lengths: number[];
  total: number;
}

/**
 * 按赛道 id 缓存引导数据。React Compiler 下对象 prop 在 effect/回调里可能丢失，
 * 因此由组件通过 id 直接读取模块级缓存，避免深层传递。
 */
let sharedGuide: TrackGuide | null = null;

export function cacheGuide(guide: TrackGuide): void {
  sharedGuide = guide;
}

export function getCachedGuide(): TrackGuide | null {
  return sharedGuide;
}

/** 把车道线点转换为世界坐标并预计算朝向与弧长 */
export function buildGuide(layout: KLLayout | null, lane = 2): TrackGuide {
  const points = layout?.lanes?.[lane]?.points ?? [];
  const samples: GuideSample[] = [];
  const lengths: number[] = [];
  let total = 0;
  for (let i = 0; i < points.length; i++) {
    const point = points[i]!;
    const x = point.x * SIM_UNIT_SCALE;
    const z = point.y * SIM_UNIT_SCALE;
    if (i > 0) {
      const previous = samples[i - 1]!;
      total += Math.hypot(x - previous.x, z - previous.z);
    }
    lengths.push(total);
    samples.push({ x, z, yaw: 0 });
  }
  for (let i = 0; i < samples.length; i++) {
    const before = samples[Math.max(0, i - 1)]!;
    const after = samples[Math.min(samples.length - 1, i + 1)]!;
    const dx = after.x - before.x;
    const dz = after.z - before.z;
    if (Math.hypot(dx, dz) > 1e-6) samples[i]!.yaw = Math.atan2(dx, dz);
  }
  return { samples, lengths, total };
}

/** 找最近的引导点索引 */
export function nearestSample(guide: TrackGuide, x: number, z: number): number {
  let best = 0;
  let bestDistance = Infinity;
  for (let i = 0; i < guide.samples.length; i++) {
    const sample = guide.samples[i]!;
    const distance = (sample.x - x) ** 2 + (sample.z - z) ** 2;
    if (distance < bestDistance) {
      bestDistance = distance;
      best = i;
    }
  }
  return best;
}

/** 取前方 lookahead 米处的目标朝向（弧度） */
export function guideYawAhead(guide: TrackGuide, index: number, lookahead = 0.35): number {
  const current = guide.lengths[index] ?? 0;
  const target = current + lookahead;
  for (let i = index; i < guide.samples.length; i++) {
    if ((guide.lengths[i] ?? 0) >= target) return guide.samples[i]!.yaw;
  }
  return guide.samples[guide.samples.length - 1]?.yaw ?? 0;
}
