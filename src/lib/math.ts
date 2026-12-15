/** 把数值钳制到 [min, max]，供几何与物理计算共用。 */
export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/** 把数值钳制到 0～1。 */
export function clamp01(value: number): number {
  return clamp(value, 0, 1);
}
