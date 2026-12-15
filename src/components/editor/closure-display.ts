/** 闭合状态文案里的厘米数；损坏坐标造成的非有限值按 0 显示。 */
export function formatClosureOffset(value: number): number {
  return Math.round(Number.isFinite(value) ? value : 0);
}

/** 闭合状态文案里的毫米高度差；非有限值同样按 0 显示。 */
export function formatClosureHeightDiff(value: number): number {
  return Math.round(Number.isFinite(value) ? value : 0);
}
