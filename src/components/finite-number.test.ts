import { describe, expect, it } from "vitest";
import { clampedRoundedNumber, finiteNumberOrZero } from "./finite-number";

describe("finiteNumberOrZero", () => {
  it("保留有限数值", () => {
    expect(finiteNumberOrZero(0)).toBe(0);
    expect(finiteNumberOrZero(12.5)).toBe(12.5);
    expect(finiteNumberOrZero(Number.MAX_VALUE)).toBe(Number.MAX_VALUE);
    expect(finiteNumberOrZero(-Number.MAX_VALUE)).toBe(-Number.MAX_VALUE);
  });

  it("非有限数值统一回退到零", () => {
    for (const value of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      expect(finiteNumberOrZero(value)).toBe(0);
      expect(Number.isFinite(finiteNumberOrZero(value))).toBe(true);
    }
  });
});

describe("clampedRoundedNumber", () => {
  it("rounds finite values after clamping to the fixed-point range", () => {
    expect(clampedRoundedNumber(12.6, 1e15)).toBe(13);
    expect(clampedRoundedNumber(Number.MAX_VALUE, 1e15)).toBe(1e15);
    expect(clampedRoundedNumber(-Number.MAX_VALUE, 1e15)).toBe(-1e15);
  });

  it("falls back to zero for non-finite values", () => {
    for (const value of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      expect(clampedRoundedNumber(value, 1e15)).toBe(0);
    }
  });
});
