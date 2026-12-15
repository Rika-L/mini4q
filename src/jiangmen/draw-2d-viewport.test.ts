import { describe, expect, it } from "vitest";
import { clampPreviewViewport } from "./draw-2d";

describe("clampPreviewViewport", () => {
  it("视口尺寸非有限时把平移钳为 0", () => {
    for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      expect(clampPreviewViewport(bad, 600, 2, { x: 100, y: -100 })).toEqual({ x: 0, y: 0 });
      expect(clampPreviewViewport(800, bad, 2, { x: 100, y: -100 })).toEqual({ x: 0, y: 0 });
    }
  });

  it("请求偏移非有限时按 0 处理", () => {
    expect(clampPreviewViewport(800, 600, 2, { x: Number.NaN, y: Number.NaN })).toEqual({ x: 0, y: 0 });
    for (const bad of [Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      const result = clampPreviewViewport(800, 600, 2, { x: bad, y: bad });
      expect(Number.isFinite(result.x)).toBe(true);
      expect(Number.isFinite(result.y)).toBe(true);
    }
  });
});
