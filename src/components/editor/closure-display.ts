/** Math.round 对 |value| >= 1e21 返回科学计数法；文案先钳到定点格式可靠范围。 */
const MAX_CLOSURE_TEXT_VALUE = 1e15;

function formatClosureNumber(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(Math.min(Math.max(value, -MAX_CLOSURE_TEXT_VALUE), MAX_CLOSURE_TEXT_VALUE));
}

/** 闭合状态文案里的厘米数；损坏坐标造成的非有限值按 0 显示。 */
export function formatClosureOffset(value: number): number {
  return formatClosureNumber(value);
}

/** 闭合状态文案里的毫米高度差；非有限值同样按 0 显示。 */
export function formatClosureHeightDiff(value: number): number {
  return formatClosureNumber(value);
}
