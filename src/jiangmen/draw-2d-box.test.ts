import { describe, expect, it } from "vitest";
import { boxIntersectsPolygon } from "./draw-2d";

const box = { x: 10, y: 10, width: 20, height: 20 };

describe("boxIntersectsPolygon", () => {
  it("多边形中的空点或非对象点被忽略而不抛错", () => {
    const mixed = [
      { x: 0, y: 0 },
      null as never,
      { x: 40, y: 0 },
      undefined as never,
      { x: 20, y: 40 },
    ];
    expect(() => boxIntersectsPolygon(box, mixed)).not.toThrow();
    expect(boxIntersectsPolygon(box, mixed)).toBe(true);
    expect(boxIntersectsPolygon(box, [null, undefined] as never)).toBe(false);
  });

  it("中心在多边形内时相交", () => {
    const triangle = [{ x: 0, y: 0 }, { x: 40, y: 0 }, { x: 20, y: 40 }];
    expect(boxIntersectsPolygon(box, triangle)).toBe(true);
  });

  it("完全分离时不相交", () => {
    const far = [{ x: 100, y: 100 }, { x: 140, y: 100 }, { x: 120, y: 140 }];
    expect(boxIntersectsPolygon(box, far)).toBe(false);
  });

  it("边穿过盒子时相交", () => {
    const strip = [{ x: 0, y: 19 }, { x: 40, y: 19 }, { x: 40, y: 21 }, { x: 0, y: 21 }];
    expect(boxIntersectsPolygon(box, strip)).toBe(true);
  });

  it("连续调用不会让复用缓冲串扰", () => {
    const triangle = [{ x: 0, y: 0 }, { x: 40, y: 0 }, { x: 20, y: 40 }];
    const far = [{ x: 100, y: 100 }, { x: 140, y: 100 }, { x: 120, y: 140 }];
    for (let index = 0; index < 5; index++) {
      expect(boxIntersectsPolygon(box, triangle)).toBe(true);
      expect(boxIntersectsPolygon(box, far)).toBe(false);
    }
  });
});
