import { describe, expect, it } from "vitest";
import { createCanvasTransform, createFitTransform } from "./draw-2d";

describe("2D transform writeScreen", () => {
  it("非法画布尺寸、缩放与视口偏移不污染坐标", () => {
    for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, -100, 0]) {
      const transform = createCanvasTransform(bad, bad, bad, { x: bad, y: bad }, 1);
      expect(Number.isFinite(transform.scale)).toBe(true);
      for (const point of [{ x: 0, y: 0 }, { x: 123.5, y: -87.25 }]) {
        const screen = transform.toScreen(point);
        expect(Number.isFinite(screen.x)).toBe(true);
        expect(Number.isFinite(screen.y)).toBe(true);
      }
    }
  });

  it("canvas transform 直接写入与 toScreen 一致", () => {
    const transform = createCanvasTransform(800, 600, 1.2, { x: 30, y: -20 }, 2);
    expect(transform.writeScreen).toBeTypeOf("function");
    for (const point of [{ x: 0, y: 0 }, { x: 123.5, y: -87.25 }]) {
      const out = { x: 0, y: 0 };
      transform.writeScreen!(point, out);
      expect(out).toEqual(transform.toScreen(point));
    }
  });

  it("fit transform 直接写入与 toScreen 一致", () => {
    const transform = createFitTransform(800, 600, { minX: -100, maxX: 240, minY: -60, maxY: 180 }, 0.08);
    expect(transform.writeScreen).toBeTypeOf("function");
    for (const point of [{ x: -100, y: -60 }, { x: 123.5, y: 47.25 }]) {
      const out = { x: 0, y: 0 };
      transform.writeScreen!(point, out);
      expect(out).toEqual(transform.toScreen(point));
    }
  });
});
