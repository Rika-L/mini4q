import { describe, expect, it } from "vitest";
import { cycleIssueFilter } from "./issue-filter";

describe("issue filter cycling", () => {
  it("按固定顺序向前循环问题筛选", () => {
    expect(cycleIssueFilter("all", 1)).toBe("error");
    expect(cycleIssueFilter("error", 1)).toBe("warning");
    expect(cycleIssueFilter("warning", 1)).toBe("all");
  });

  it("按固定顺序向后循环问题筛选", () => {
    expect(cycleIssueFilter("all", -1)).toBe("warning");
    expect(cycleIssueFilter("warning", -1)).toBe("error");
    expect(cycleIssueFilter("error", -1)).toBe("all");
  });

  it("未知或缺失的当前筛选重置为全部，而不是跳到错误筛选", () => {
    expect(cycleIssueFilter("stale", 1)).toBe("all");
    expect(cycleIssueFilter("stale", -1)).toBe("all");
    expect(cycleIssueFilter(undefined, 1)).toBe("all");
    expect(cycleIssueFilter(undefined, -1)).toBe("all");
  });
});
