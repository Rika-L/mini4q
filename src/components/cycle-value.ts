/**
 * 固定选项列表的循环选择；方向只在 ±1 间使用。
 * unknownBase="start" 时未知值从首项出发再移动，保留筛选器的左右方向语义；
 * 否则未知值直接落到首项，保留模拟器倍率/相机的旧行为。
 */
export function cycleValue<T>(values: readonly T[], current: unknown, direction: -1 | 1 = 1, unknownBase: "start" | "first" = "first"): T {
  if (!Array.isArray(values) || values.length === 0) return undefined as T;
  const index = values.indexOf(current as T);
  if (index < 0) return values[unknownBase === "start" ? (direction + values.length) % values.length : 0]!;
  return values[(index + direction + values.length) % values.length]!;
}
