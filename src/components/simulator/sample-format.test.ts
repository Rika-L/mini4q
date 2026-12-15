import { describe, expect, it } from "vitest";
import { formatSample, safeToFixedDigits } from "./sample-format";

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

  it("非法小数位回退到 1 位，不抛 RangeError", () => {
    for (const digits of [Number.NaN, Number.POSITIVE_INFINITY, -1, 101, 1.5]) {
      expect(formatSample(12.34, digits)).toBe("12.3");
      expect(safeToFixedDigits(digits)).toBe(1);
    }
    expect(safeToFixedDigits(0)).toBe(0);
    expect(safeToFixedDigits(100)).toBe(100);
  });

  it("极大有限值保持定点格式，不输出科学计数法", () => {
    const value = Number.MAX_VALUE;
    expect(formatSample(value, 2)).not.toMatch(/e[+-]/i);
    expect(formatSample(value, 2)).toBe("1000000000000000.00");
    expect(formatSample(-value, 0)).toBe("-1000000000000000");
  });
});
