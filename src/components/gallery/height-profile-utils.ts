import { heightAt } from "@/core/geom";
import { finiteNumberOrZero } from "@/components/finite-number";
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
}

const MAX_HEIGHT_TEXT_VALUE = 1e15;

/** 剖面文字中的毫米值先钳到定点格式可靠范围，避免极大有限值输出科学计数法；非有限值按地面 0 处理。 */
export function formatProfileHeightMm(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(Math.min(Math.max(value, -MAX_HEIGHT_TEXT_VALUE), MAX_HEIGHT_TEXT_VALUE));
}

/** 按 heightAt 采样并映射到剖面图的屏幕坐标；地面参考线按 z=0 定位而非最低点。 */
export function heightProfileGeometry(def: PieceDef): HeightProfileGeometry {
  const values: number[] = new Array(PROFILE_STEPS + 1);
  let min = 0;
  let max = 0;
  for (let index = 0; index <= PROFILE_STEPS; index++) {
    const value = heightAt(def.height, index / PROFILE_STEPS, 0);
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
    parts[index] = `${((index / PROFILE_STEPS) * PROFILE_WIDTH).toFixed(1)},${toY(values[index]!).toFixed(1)}`;
  }
  return {
    points: parts.join(" "),
    groundY: toY(0),
    entryHeight: values[0]!,
    exitHeight: values[values.length - 1]!,
  };
}
