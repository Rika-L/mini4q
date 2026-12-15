/**
 * 跳台类特殊零件的可视化规则（数据驱动，避免在场景构建器里散落零件 id 硬编码）。
 *
 * 飞鼠换道器这类零件在五条平地车道之外，额外带两条“从地面隆起的跳台”：
 * 断口两端要有落到地面的实体垂直切面，两条坡道侧面也要落到地面，
 * 从而呈现“双端起伏 + 中间腾空”的真实造型，且不依赖门形支柱。
 */
import type { KLSurfaceShape } from "./types";

const MM_TO_UNITS = 0.12;

export interface RampCap {
  laneIndex: number;
  /** -1 = 取该坡道最后一个采样点，0 = 取第一个采样点 */
  index: number;
  port: string;
}

export interface RampVisual {
  /** 额外跳台占用的车道下标（平地 0..4 之外的坡道） */
  laneIndices: number[];
  /** 断口两端需要画落地垂直切面的位置 */
  caps: RampCap[];
  /** 落到地面的 z（江门单位） */
  groundZ: number;
}

const RAMP_SHAPE_KEYS = new Set(["musasabi-changer"]);

/**
 * 若 shape 是跳台类特殊零件，返回其可视化规则；否则返回 null。
 * `groundZ` 与场景构建器原本的地面基准保持一致（0.6 单位下沉）。
 */
export function rampVisualFor(
  shape: KLSurfaceShape | undefined,
  inletZ: number,
): RampVisual | null {
  if (!shape || !RAMP_SHAPE_KEYS.has(String(shape.key))) return null;
  const laneCount = shape.lanes.length;
  const laneIndices = Array.from({ length: Math.max(0, laneCount - 5) }, (_, offset) => 5 + offset);
  const [launchLane, landingLane] = laneIndices;
  const caps: RampCap[] =
    launchLane !== undefined && landingLane !== undefined
      ? [
          { laneIndex: launchLane, index: -1, port: "outlet" },
          { laneIndex: landingLane, index: 0, port: "inlet" },
        ]
      : [];
  return {
    laneIndices,
    caps,
    groundZ: inletZ - MM_TO_UNITS * (shape.originZ || 0) - 0.6,
  };
}
