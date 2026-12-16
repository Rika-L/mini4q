import { safeToFixedDigits } from "./sample-format";

const MAX_PARAM_DISPLAY_VALUE = 1e15;

/** 调参面板中的数值显示：损坏参数按默认值 0 处理，避免 toFixed 抛错或显示 NaN。 */
export function formatPhysicsParam(value: number, digits: number): string {
  const safeDigits = safeToFixedDigits(digits);
  if (typeof value !== "number" || !Number.isFinite(value)) return (0).toFixed(safeDigits);
  const clamped = Math.min(Math.max(value, -MAX_PARAM_DISPLAY_VALUE), MAX_PARAM_DISPLAY_VALUE);
  return clamped.toFixed(safeDigits);
}
