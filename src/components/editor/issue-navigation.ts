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
  const seen = new Set<number>();
  const locatable: number[] = [];
  for (const issue of issues) {
    if (filter !== "all" && issue.level !== filter) continue;
    if (!isLocatableIssue(issue) || seen.has(issue.pieceIndex as number)) continue;
    seen.add(issue.pieceIndex as number);
    locatable.push(issue.pieceIndex as number);
  }
  return locatable;
}
