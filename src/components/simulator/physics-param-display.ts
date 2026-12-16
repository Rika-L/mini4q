/** 调参面板中的数值显示：损坏参数按默认值 0 处理，避免 toFixed 抛错或显示 NaN。 */
export function formatPhysicsParam(value: number, digits: number): string {
  if (typeof value !== "number" || !Number.isFinite(value)) return (0).toFixed(digits);
  return value.toFixed(digits);
}
