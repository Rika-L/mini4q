import { safeToFixedDigits } from "@/components/simulator/sample-format";

/** 状态栏数值统一走定点格式：极大有限值先钳制，避免 toFixed 输出科学计数法。 */
const MAX_STATUS_VALUE = 1e15;

function finiteStatusValue(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(MAX_STATUS_VALUE, Math.max(-MAX_STATUS_VALUE, value));
}

export function formatStatusMeters(value: number, digits: number): string {
  return finiteStatusValue(value).toFixed(safeToFixedDigits(digits));
}

export function formatStatusCentimetersAsMeters(value: number, digits: number): string {
  return finiteStatusValue(value / 100).toFixed(safeToFixedDigits(digits));
}

export function formatStatusInteger(value: number): string {
  return String(Math.trunc(finiteStatusValue(value)));
}
