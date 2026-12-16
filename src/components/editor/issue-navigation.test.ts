import { describe, expect, it } from "vitest";
import { isLocatableIssue, locatableIssueIndexes, nextIssueIndex } from "./issue-navigation";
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

  it("skips null and primitive entries before reading filter fields", () => {
    const damaged = [null, undefined, 42, "issue", { level: "error", pieceIndex: 5 }] as never;
    expect(() => locatableIssueIndexes(damaged, "error" as IssueFilter)).not.toThrow();
    expect(() => locatableIssueIndexes(damaged, "all" as IssueFilter)).not.toThrow();
    expect(locatableIssueIndexes(damaged, "error" as IssueFilter)).toEqual([5]);
  });

  it("returns an empty list when the issues container is corrupted", () => {
    for (const damaged of [null, undefined, 42, "issues", {}]) {
      expect(() => locatableIssueIndexes(damaged as never, "error" as IssueFilter)).not.toThrow();
      expect(locatableIssueIndexes(damaged as never, "error" as IssueFilter)).toEqual([]);
    }
  });
});

describe("nextIssueIndex", () => {
  const indices = [1, 4, 7];

  it("未选中时从第一项开始，避免跳过首个问题", () => {
    expect(nextIssueIndex(indices, -1, 1)).toBe(1);
    expect(nextIssueIndex(indices, -1, -1)).toBe(7);
  });

  it("选中非问题模块时也从第一个问题开始", () => {
    expect(nextIssueIndex(indices, 0, 1)).toBe(1);
    expect(nextIssueIndex(indices, 9, 1)).toBe(1);
  });

  it("按方向循环定位到相邻问题", () => {
    expect(nextIssueIndex(indices, 1, 1)).toBe(4);
    expect(nextIssueIndex(indices, 7, 1)).toBe(1);
    expect(nextIssueIndex(indices, 1, -1)).toBe(7);
  });
});
