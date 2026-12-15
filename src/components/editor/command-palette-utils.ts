/**
 * 把高亮下标钳制到当前结果范围。命令列表会随编辑状态变化（例如删除后动作变少），
 * 若不钳制，Enter 会从越界下标取到 undefined，看起来像失灵。
 */
export function clampActiveIndex(active: number, length: number): number {
  if (length <= 0) return 0;
  if (active < 0) return 0;
  return active >= length ? length - 1 : active;
}
