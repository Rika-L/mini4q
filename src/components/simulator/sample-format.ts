/** 采样值的统一显示口径：非有限值按占位符输出，避免 CSV/SVG 文案里出现 NaN。 */
export function formatSample(value: number, digits: number, fallback = ""): string {
  return Number.isFinite(value) ? value.toFixed(digits) : fallback;
}
