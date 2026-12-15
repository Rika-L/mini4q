import { describe, expect, it } from "vitest";
import { formatClosureHeightDiff, formatClosureOffset } from "./closure-display";

describe("闭合状态文案数值", () => {
  it("有限数值按整数毫米/厘米展示", () => {
    expect(formatClosureOffset(12.6)).toBe(13);
    expect(formatClosureOffset(-12.6)).toBe(-13);
    expect(formatClosureHeightDiff(3.4)).toBe(3);
  });

  it("损坏坐标造成的非有限闭合数值按 0 处理，不显示 Infinity/NaN", () => {
    for (const value of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      expect(formatClosureOffset(value)).toBe(0);
      expect(formatClosureHeightDiff(value)).toBe(0);
      expect(Number.isFinite(formatClosureOffset(value))).toBe(true);
      expect(Number.isFinite(formatClosureHeightDiff(value))).toBe(true);
    }
  });

  it("extreme finite values stay fixed-point without scientific notation", () => {
    expect(String(formatClosureOffset(Number.MAX_VALUE))).not.toMatch(/e[+-]/i);
    expect(String(formatClosureHeightDiff(-Number.MAX_VALUE))).not.toMatch(/e[+-]/i);
    expect(formatClosureOffset(Number.MAX_VALUE)).toBe(1e15);
    expect(formatClosureHeightDiff(-Number.MAX_VALUE)).toBe(-1e15);
  });
});
