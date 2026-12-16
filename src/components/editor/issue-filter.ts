import { cycleValue } from "../cycle-value";

export const ISSUE_FILTERS = ["all", "error", "warning"] as const;

export type IssueFilter = (typeof ISSUE_FILTERS)[number];

/** 按方向循环问题筛选；未知/损坏的当前值按“全部”处理，再应用方向。 */
export function cycleIssueFilter(current: IssueFilter | string | undefined, direction: -1 | 1): IssueFilter {
  return cycleValue(ISSUE_FILTERS, current, direction, "start");
}
