import { finiteNumberOrZero } from "@/components/finite-number";

/** Math.round 对 |value| >= 1e21 返回科学计数法；文案先钳到定点格式可靠范围。 */
const MAX_CLOSURE_TEXT_VALUE = 1e15;

function formatClosureNumber(value: number): number {
  const safeValue = finiteNumberOrZero(value);
  return Math.round(Math.min(Math.max(safeValue, -MAX_CLOSURE_TEXT_VALUE), MAX_CLOSURE_TEXT_VALUE));
}

/** 闭合状态文案里的厘米数；损坏坐标造成的非有限值按 0 显示。 */
export function formatClosureOffset(value: number): number {
  return formatClosureNumber(value);
}

/** 闭合状态文案里的毫米高度差；非有限值同样按 0 显示。 */
export function formatClosureHeightDiff(value: number): number {
  return formatClosureNumber(value);
}

/** 是否提示末端缺口；阈值必须按原始坐标判断，不能用取整后的显示值。 */
export function shouldShowClosureGap(closed: boolean, offset: number, heightDiff: number): boolean {
  if (closed) return false;
  const safeOffset = finiteNumberOrZero(offset);
  const safeHeightDiff = finiteNumberOrZero(heightDiff);
  return safeOffset > 10 || Math.abs(safeHeightDiff) > 2;
}
