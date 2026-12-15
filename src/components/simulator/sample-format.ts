/** toFixed 只接受 0～100 的整数位数；非法位数回退到 1 位，避免 RangeError。 */
export function safeToFixedDigits(digits: number): number {
  return Number.isInteger(digits) && digits >= 0 && digits <= 100 ? digits : 1;
}

/** 采样值的统一显示口径：非有限值按占位符输出，避免 CSV/SVG 文案里出现 NaN。 */
export function formatSample(value: number, digits: number, fallback = ""): string {
  return Number.isFinite(value) ? value.toFixed(safeToFixedDigits(digits)) : fallback;
}
