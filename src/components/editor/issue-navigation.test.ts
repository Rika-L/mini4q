import { describe, expect, it } from "vitest";
import { isLocatableIssue, locatableIssueIndexes } from "./issue-navigation";
import type { IssueFilter } from "./issue-filter";

type Issue = { code?: string; level?: "error" | "warning"; pieceIndex?: number };

describe("isLocatableIssue", () => {
  it("只接受非负整数下标，避免 -1 被 focusPiece 当成末块哨兵", () => {
    expect(isLocatableIssue({ level: "error", pieceIndex: 0 })).toBe(true);
    for (const pieceIndex of [undefined, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(isLocatableIssue({ level: "error", pieceIndex })).toBe(false);
    }
  });
});

describe("locatableIssueIndexes", () => {
  const issues: Issue[] = [
    { code: "a", level: "error", pieceIndex: 2 },
    { code: "b", level: "error", pieceIndex: 2 },
    { code: "c", level: "warning", pieceIndex: -1 },
    { code: "d", level: "error" },
    { code: "e", level: "warning", pieceIndex: 1 },
  ];

  it("保留首个可定位下标并按筛选级别去重", () => {
    expect(locatableIssueIndexes(issues, "all" as IssueFilter)).toEqual([2, 1]);
    expect(locatableIssueIndexes(issues, "error" as IssueFilter)).toEqual([2]);
    expect(locatableIssueIndexes(issues, "warning" as IssueFilter)).toEqual([1]);
  });
});
