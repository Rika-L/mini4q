import { describe, expect, it } from "vitest";
import { fitCamera } from "./camera";
import { jiangmenOrigin } from "./jiangmen-2d";

describe("?? 2D ????", () => {
  it("fitCamera ???????????????????????", () => {
    const size = { width: 361, height: 320 };
    const bounds = { minX: 0, maxX: 360, minY: -29.5, maxY: 29.5 };
    const camera = fitCamera(bounds, size.width, size.height, 10, 1.6);
    const origin = jiangmenOrigin(camera, size);
    const centerX = origin.x + ((bounds.minX + bounds.maxX) / 2) * camera.scale;
    const centerY = origin.y + ((bounds.minY + bounds.maxY) / 2) * camera.scale;
    expect(centerX).toBeCloseTo(size.width / 2, 5);
    expect(centerY).toBeCloseTo(size.height / 2, 5);
  });
});

describe("jiangmenOrigin", () => {
  it("正常相机与视口按画布中心换算原点", () => {
    expect(jiangmenOrigin({ scale: 2, x: 10, y: -20 }, { width: 800, height: 600 })).toEqual({ x: 380, y: 340 });
  });

  it("相机或视口含非有限值时仍返回有限原点", () => {
    for (const camera of [
      { scale: Number.NaN, x: 10, y: -20 },
      { scale: 2, x: Number.POSITIVE_INFINITY, y: -20 },
      { scale: 2, x: 10, y: Number.NaN },
    ]) {
      const origin = jiangmenOrigin(camera, { width: 800, height: 600 });
      expect(Number.isFinite(origin.x)).toBe(true);
      expect(Number.isFinite(origin.y)).toBe(true);
    }
    for (const size of [
      { width: Number.NaN, height: 600 },
      { width: 800, height: Number.NEGATIVE_INFINITY },
    ]) {
      const origin = jiangmenOrigin({ scale: 2, x: 10, y: -20 }, size);
      expect(Number.isFinite(origin.x)).toBe(true);
      expect(Number.isFinite(origin.y)).toBe(true);
    }
  });
});
