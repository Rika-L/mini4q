import { heightAt } from "@/core/geom";
import { clampedRoundedNumber, finiteNumberOrZero } from "@/components/finite-number";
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

const MAX_HEIGHT_TEXT_VALUE = 1e15;

/** 剖面文字中的毫米值先钳到定点格式可靠范围，避免极大有限值输出科学计数法；非有限值按地面 0 处理。 */
export function formatProfileHeightMm(value: number): number {
  return clampedRoundedNumber(value, MAX_HEIGHT_TEXT_VALUE);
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
    // 自定义起伏数据含 NaN 时回退到地面，避免 toY 产出 "NaN" 污染整条 polyline。
    const safeValue = finiteNumberOrZero(value);
    values[index] = safeValue;
    if (safeValue < min) min = safeValue;
    if (safeValue > max) max = safeValue;
  }
  const range = Math.max(1, max - min);
  // 消费方按有限 y 坐标裁剪地面参考线；单次非有限运算会把 NaN/Infinity 传播到所有点。
  const toY = (value: number) => {
    const y = PROFILE_BASELINE_Y - ((value - min) / range) * PROFILE_AMPLITUDE;
    return Number.isFinite(y) ? y : PROFILE_BASELINE_Y;
  };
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
