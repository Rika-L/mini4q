import type { PieceDef } from "@/core/model/types";
import { categoryLabel, pieceSearchText } from "@/lib/piece-format";
import { normalizeSearchQuery } from "../search-query";

/**
 * 把高亮下标钳制到当前结果范围。命令列表会随编辑状态变化（例如删除后动作变少），
 * 若不钳制，Enter 会从越界下标取到 undefined，看起来像失灵。
 */
export function clampActiveIndex(active: number, length: number): number {
  // 结果数来自动态列表；非有限/小数长度先归整，否则末位会算出小数下标（如 length=2.7 → 1.7）。
  if (!Number.isFinite(length) || length <= 0) return 0;
  const safeLength = Math.floor(length);
  if (safeLength <= 0) return 0;
  if (!Number.isFinite(active) || active < 0) return 0;
  const index = Math.floor(active);
  return index >= safeLength ? safeLength - 1 : index;
}

/**
 * 从当前高亮项沿方向找下一个可用项；跳过 disabled，到末尾回绕。
 * current 可能是列表收缩前的旧下标，先钳到当前范围再从它出发，
 * 否则取模会落到与用户预期无关的位置。全是禁用项时保持原位。
 */
export function nextEnabledIndex<T extends { disabled?: boolean }>(current: number, step: number, items: T[]): number {
  const length = items.length;
  if (length === 0) return 0;
  const direction = Number.isFinite(step) && step < 0 ? -1 : 1;
  const start = clampActiveIndex(current, length);
  for (let offset = 1; offset <= length; offset++) {
    const next = ((start + direction * offset) % length + length) % length;
    if (!items[next]?.disabled) return next;
  }
  return start;
}

/** 鼠标移入只高亮可用命令，禁用项保持原有高亮，避免 Enter 落到不可执行的动作上。 */
export function hoverEnabledIndex<T extends { disabled?: boolean }>(current: number, index: number, items: T[]): number {
  return items[index]?.disabled ? current : index;
}

/**
 * Home/End 跳转目标：跳到首个/末个可用命令；全是禁用项时保持原下标。
 */
export function edgeEnabledIndex<T extends { disabled?: boolean }>(items: T[], edge: "home" | "end", current: number): number {
  if (!Array.isArray(items) || items.length === 0) return 0;
  const start = edge === "home" ? 0 : items.length - 1;
  const step = edge === "home" ? 1 : -1;
  for (let index = start; index >= 0 && index < items.length; index += step) {
    if (!items[index]?.disabled) return index;
  }
  return clampActiveIndex(current, items.length);
}

export interface PaletteCommand {
  disabled?: boolean;
  searchOnly?: boolean;
  searchText?: string;
}

/** 添加零件命令的搜索文本：动作名 + 零件库统一关键词（名称/id/家族/类别/高度）。 */
export function addPieceCommandSearchText(def: PieceDef): string {
  const label = `添加 ${def.name}`;
  const detail = `${categoryLabel(def.category)} · ${def.id}`;
  return `${label} ${detail} ${pieceSearchText(def)}`.toLocaleLowerCase();
}

/**
 * 命令面板的搜索结果：空查询只显示常用可用命令；有查询时按匹配顺序取前 20，
 * 并把首个可用项提到最前，让回车在任何时候都能执行有效动作。
 */
export function filterPaletteCommands<T extends PaletteCommand>(commands: T[], query: string): T[] {
  const normalized = normalizeSearchQuery(query);
  // 命令列表可能混入持久化/外部入口带来的空项；空查询分支没有 searchText 校验兜底，
  // 若直接读取 disabled/null，会让整个命令面板渲染失败。
  const safeCommands = Array.isArray(commands) ? commands.filter((command) => !!command && typeof command === "object") : [];
  if (!normalized) {
    const enabled = safeCommands.filter((command) => !command.disabled && !command.searchOnly);
    // 没有常用可用命令时保持空列表：回退到禁用/搜索专用命令会让面板一打开就显示不可用项。
    return enabled.slice(0, 12);
  }
  const matches = safeCommands.filter((command) => typeof command.searchText === "string" && command.searchText.includes(normalized));
  const firstEnabled = matches.findIndex((command) => !command.disabled);
  if (firstEnabled <= 0) return matches.slice(0, 20);
  // 先把首个可用项提到最前再截断：否则前 20 个全是禁用项时，回车永远执行不了有效动作。
  return [matches[firstEnabled]!, ...matches.slice(0, firstEnabled), ...matches.slice(firstEnabled + 1)].slice(0, 20);
}
