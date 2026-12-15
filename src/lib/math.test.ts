import { describe, expect, it } from "vitest";
import { clamp, clamp01 } from "./math";

describe("数值工具", () => {
  it("clamp 钳制到指定区间", () => {
    expect(clamp(-5, 0, 10)).toBe(0);
    expect(clamp(4, 0, 10)).toBe(4);
    expect(clamp(15, 0, 10)).toBe(10);
  });

  it("NaN 钳制回退到下界，Infinity 保持原有端点语义", () => {
    expect(clamp(Number.NaN, -5, 10)).toBe(-5);
    expect(clamp01(Number.NaN)).toBe(0);
    expect(clamp(Number.POSITIVE_INFINITY, -5, 10)).toBe(10);
    expect(clamp(Number.NEGATIVE_INFINITY, -5, 10)).toBe(-5);
    expect(clamp01(Number.POSITIVE_INFINITY)).toBe(1);
    expect(clamp01(Number.NEGATIVE_INFINITY)).toBe(0);
  });

  it("clamp01 钳制到 0～1", () => {
    expect(clamp01(-1)).toBe(0);
    expect(clamp01(0.4)).toBe(0.4);
    expect(clamp01(2)).toBe(1);
  });
});
