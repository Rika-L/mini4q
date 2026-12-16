import { describe, expect, it } from "vitest";
import { normalizeSearchQuery } from "./search-query";

describe("normalizeSearchQuery", () => {
  it("去掉首尾空白并统一为小写", () => {
    expect(normalizeSearchQuery("  SpeedWAY  ")).toBe("speedway");
    expect(normalizeSearchQuery(" 弯道 ")).toBe("弯道");
  });

  it("非字符串查询按空查询处理，不让搜索面板抛错", () => {
    for (const value of [null, undefined, 42, {}, [], { trim: 1 }, true]) {
      expect(normalizeSearchQuery(value)).toBe("");
    }
  });

  it("空白字符串仍返回空字符串", () => {
    expect(normalizeSearchQuery("   \t\n ")).toBe("");
  });
});
