/** 把数值钳制到 [min, max]，供几何与物理计算共用。 */
export function clamp(value: number, min: number, max: number): number {
  // NaN 经 Math.min/max 仍会传播；无法比较时回退到区间下界。
  // ±Infinity 由原表达式自然钳到 max/min，保持既有语义。
  if (Number.isNaN(value)) return min;
  return Math.max(min, Math.min(max, value));
}

/** 把数值钳制到 0～1。 */
export function clamp01(value: number): number {
  return clamp(value, 0, 1);
}
