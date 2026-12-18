import type { IssueFilter } from "./issue-filter";

interface LocatableCandidate {
  level?: string;
  pieceIndex?: number;
}

/** -1 对 focusPiece 是“末块”哨兵，负数或非整数下标不能当作可定位问题。 */
export function isLocatableIssue(issue: LocatableCandidate | null | undefined): boolean {
  return !!issue && Number.isInteger(issue.pieceIndex) && (issue.pieceIndex as number) >= 0;
}

/** 按筛选级别收集可定位的模块下标，同一模块的多条问题只保留一次。 */
export function locatableIssueIndexes(
  issues: readonly LocatableCandidate[],
  filter: IssueFilter,
): number[] {
  if (!Array.isArray(issues)) return [];
  const seen = new Set<number>();
  const locatable: number[] = [];
  for (const issue of issues) {
    if (!issue || typeof issue !== "object") continue;
    if (filter !== "all" && issue.level !== filter) continue;
    if (!isLocatableIssue(issue) || seen.has(issue.pieceIndex as number)) continue;
    seen.add(issue.pieceIndex as number);
    locatable.push(issue.pieceIndex as number);
  }
  return locatable;
}

/**
 * 沿方向定位下一个可处理的问题模块；未选中或当前模块不是问题时从首/末项开始。
 * 空列表返回 null，调用方据此保持当前状态。
 */
export function nextIssueIndex(
  locatable: readonly number[],
  currentIndex: number,
  direction: -1 | 1,
): number | null {
  // 定位列表与当前下标来自编辑器状态和持久化数据；损坏容器不能在工具栏交互时抛 TypeError，
  // 非有限/非法的当前下标也不能让取模循环卡住或定位到错误的问题模块。
  if (!Array.isArray(locatable) || locatable.length === 0) return null;
  const safeDirection = direction === -1 ? -1 : direction === 1 ? 1 : null;
  if (safeDirection === null) return null;
  const safeCurrent = Number.isInteger(currentIndex) && currentIndex >= 0 ? currentIndex : -1;
  const at = safeCurrent < 0 ? -1 : locatable.indexOf(safeCurrent);
  if (at < 0) return safeDirection > 0 ? locatable[0]! : locatable[locatable.length - 1]!;
  return locatable[(at + safeDirection + locatable.length) % locatable.length]!;
}
