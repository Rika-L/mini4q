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

  it("未知筛选按全部为基准继续沿方向循环", () => {
    expect(cycleIssueFilter("stale", 1)).toBe("error");
    expect(cycleIssueFilter("stale", -1)).toBe("warning");
    expect(cycleIssueFilter(undefined, 1)).toBe("error");
    expect(cycleIssueFilter(undefined, -1)).toBe("warning");
  });
});
