import { describe, expect, it } from "vitest";
import { formatZoomPercent } from "./zoom-display";

describe("formatZoomPercent", () => {
  it("按工程缩放倍率显示为整数百分比", () => {
    expect(formatZoomPercent(1)).toBe(100);
    expect(formatZoomPercent(1.25)).toBe(125);
    expect(formatZoomPercent(0.8)).toBe(80);
  });

  it("损坏的缩放倍率回退到 100%，不显示 NaN/Infinity", () => {
    for (const scale of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, 0, -1, undefined, null, "1.5"]) {
      expect(formatZoomPercent(scale as never)).toBe(100);
    }
  });

  it("极大倍率钳到可显示范围，避免长串数字挤坏工具栏", () => {
    expect(formatZoomPercent(Number.MAX_VALUE)).toBe(100000);
  });
});
