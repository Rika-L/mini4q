import { heightAt } from "@/core/geom";
import type { PieceDef } from "@/core/model/types";

/** 高度剖面图的固定画布尺寸。 */
export const PROFILE_STEPS = 48;
export const PROFILE_WIDTH = 300;
export const PROFILE_HEIGHT = 92;
export const PROFILE_BASELINE_Y = 70;
export const PROFILE_AMPLITUDE = 56;

export interface HeightProfileGeometry {
  /** polyline 的 "x,y x,y …" 点串。 */
  points: string;
  /** z=0 地面对应的 y；可能为负/超出画布，调用方再决定是否画虚线。 */
  groundY: number;
  entryHeight: number;
  exitHeight: number;
  /** 腾空区间两端的屏幕坐标，供组件画虚线弧；无 gap 时为 null。 */
  gapEdge: { x1: number; x2: number; y: number } | null;
}

/** 腾空换道的中段区间不画剖面线（由组件用虚线单独表示）。 */
export interface HeightProfileGap {
  start: number;
  end: number;
}

/** 按 heightAt 采样并映射到剖面图的屏幕坐标；地面参考线按 z=0 定位而非最低点。 */
export function heightProfileGeometry(def: PieceDef, options: { steps?: number; gap?: HeightProfileGap } = {}): HeightProfileGeometry {
  const steps = options.steps ?? PROFILE_STEPS;
  const gap = options.gap;
  const values: number[] = new Array(steps + 1);
  let min = 0;
  let max = 0;
  for (let index = 0; index <= steps; index++) {
    const value = heightAt(def.height, index / steps, 0);
    values[index] = value;
    if (value < min) min = value;
    if (value > max) max = value;
  }
  const range = Math.max(1, max - min);
  const toY = (value: number) => PROFILE_BASELINE_Y - ((value - min) / range) * PROFILE_AMPLITUDE;
  const parts: string[] = new Array(values.length);
  for (let index = 0; index < values.length; index++) {
    const t = index / steps;
    parts[index] = gap && t > gap.start && t < gap.end
      ? ""
      : `${(t * PROFILE_WIDTH).toFixed(1)},${toY(values[index]!).toFixed(1)}`;
  }
  const gapEdge = gap
    ? { x1: gap.start * PROFILE_WIDTH, x2: gap.end * PROFILE_WIDTH, y: toY(max) }
    : null;
  return {
    points: parts.filter(Boolean).join(" "),
    groundY: toY(0),
    entryHeight: values[0]!,
    exitHeight: values[values.length - 1]!,
    gapEdge,
  };
}
