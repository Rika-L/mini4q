export const ISSUE_FILTERS = ["all", "error", "warning"] as const;

export type IssueFilter = (typeof ISSUE_FILTERS)[number];

/** 按方向循环问题筛选；未知/损坏的当前值按“全部”处理，再应用方向。 */
export function cycleIssueFilter(current: IssueFilter | string | undefined, direction: -1 | 1): IssueFilter {
  const index = ISSUE_FILTERS.indexOf(current as IssueFilter);
  // 未知值按「全部」为基准，让左右方向键仍能切换到相邻的真实筛选。
  if (index < 0) return ISSUE_FILTERS[(ISSUE_FILTERS.indexOf("all") + direction + ISSUE_FILTERS.length) % ISSUE_FILTERS.length]!;
  return ISSUE_FILTERS[(index + direction + ISSUE_FILTERS.length) % ISSUE_FILTERS.length]!;
}
