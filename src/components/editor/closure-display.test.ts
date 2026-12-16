import { describe, expect, it } from "vitest";
import { formatClosureHeightDiff, formatClosureOffset, shouldShowClosureGap } from "./closure-display";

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

describe("闭合缺口提示判定", () => {
  it("按原始距离判定超过 10cm 的缺口，不受显示取整影响", () => {
    expect(shouldShowClosureGap(false, 10.4, 0)).toBe(true);
    expect(shouldShowClosureGap(false, 10, 0)).toBe(false);
  });

  it("按原始高度差判定超过 2mm 的缺口，不受显示取整影响", () => {
    expect(shouldShowClosureGap(false, 0, 2.4)).toBe(true);
    expect(shouldShowClosureGap(false, 0, -2.4)).toBe(true);
    expect(shouldShowClosureGap(false, 0, 2)).toBe(false);
    expect(shouldShowClosureGap(false, 0, -2)).toBe(false);
  });

  it("已闭合赛道不提示缺口", () => {
    expect(shouldShowClosureGap(true, 10.4, 2.4)).toBe(false);
  });

  it("损坏的非有限坐标按 0 处理", () => {
    for (const value of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      expect(shouldShowClosureGap(false, value, value)).toBe(false);
    }
  });
});
