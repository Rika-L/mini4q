/** 非有限数值按地面 0 处理，避免文案或 SVG 坐标出现 NaN/Infinity。 */
export function finiteNumberOrZero(value: number): number {
  return Number.isFinite(value) ? value : 0;
}

/** 有限数值先钳到定点格式可靠范围再取整；非有限值按 0 处理。 */
export function clampedRoundedNumber(value: number, limit: number): number {
  const safeValue = finiteNumberOrZero(value);
  return Math.round(Math.min(Math.max(safeValue, -limit), limit));
}
