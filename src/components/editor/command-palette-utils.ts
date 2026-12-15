/**
 * 把高亮下标钳制到当前结果范围。命令列表会随编辑状态变化（例如删除后动作变少），
 * 若不钳制，Enter 会从越界下标取到 undefined，看起来像失灵。
 */
export function clampActiveIndex(active: number, length: number): number {
  if (length <= 0) return 0;
  if (!Number.isFinite(active) || active < 0) return 0;
  const index = Math.floor(active);
  return index >= length ? length - 1 : index;
}

export interface PaletteCommand {
  disabled?: boolean;
  searchOnly?: boolean;
  searchText?: string;
}

/**
 * 命令面板的搜索结果：空查询只显示常用可用命令；有查询时按匹配顺序取前 20，
 * 并把首个可用项提到最前，让回车在任何时候都能执行有效动作。
 */
export function filterPaletteCommands<T extends PaletteCommand>(commands: T[], query: string): T[] {
  const normalized = query.trim().toLocaleLowerCase();
  if (!normalized) {
    const enabled = commands.filter((command) => !command.disabled && !command.searchOnly);
    return enabled.length > 0 ? enabled.slice(0, 12) : commands.slice(0, 12);
  }
  const matches = commands.filter((command) => (command.searchText ?? "").includes(normalized)).slice(0, 20);
  const firstEnabled = matches.findIndex((command) => !command.disabled);
  return firstEnabled > 0
    ? [matches[firstEnabled]!, ...matches.slice(0, firstEnabled), ...matches.slice(firstEnabled + 1)]
    : matches;
}
