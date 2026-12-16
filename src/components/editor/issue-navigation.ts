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
  if (locatable.length === 0) return null;
  const at = locatable.indexOf(currentIndex);
  if (at < 0) return direction > 0 ? locatable[0]! : locatable[locatable.length - 1]!;
  return locatable[(at + direction + locatable.length) % locatable.length]!;
}
