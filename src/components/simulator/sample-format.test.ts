import { describe, expect, it } from "vitest";
import { formatSample } from "./sample-format";

describe("formatSample", () => {
  it("按小数位格式化有限值", () => {
    expect(formatSample(12.345, 2)).toBe("12.35");
    expect(formatSample(12, 0)).toBe("12");
  });

  it("非有限值回退到占位符", () => {
    for (const value of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      expect(formatSample(value, 2)).toBe("");
      expect(formatSample(value, 2, "—")).toBe("—");
    }
  });
});
