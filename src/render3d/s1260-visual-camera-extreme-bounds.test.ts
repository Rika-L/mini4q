import { describe, expect, it } from "vitest";
import { initialCamera, resolveSceneYaw } from "./visual-scene";

describe("S1260 visual camera extreme bounds", () => {
  it("keeps camera finite for extreme finite bounds", () => {
    const bounds = {
      minX: -Number.MAX_VALUE, maxX: Number.MAX_VALUE,
      minY: -Number.MAX_VALUE, maxY: Number.MAX_VALUE,
      minZ: -Number.MAX_VALUE, maxZ: Number.MAX_VALUE,
    };
    const camera = initialCamera(bounds, [0, 0, 0], resolveSceneYaw(undefined));
    expect(camera.every(Number.isFinite)).toBe(true);
  });

  it("clamps non-finite target components", () => {
    const bounds = { minX: -2, maxX: 2, minY: -1, maxY: 1, minZ: -2, maxZ: 2 };
    const camera = initialCamera(bounds, [Number.NaN, Number.POSITIVE_INFINITY, 5], 0);
    expect(camera.every(Number.isFinite)).toBe(true);
  });

  it("keeps the ordinary framing distance", () => {
    const bounds = { minX: -2, maxX: 2, minY: -1, maxY: 1, minZ: -2, maxZ: 2 };
    const camera = initialCamera(bounds, [0, 0, 0], 0);
    expect(camera[0]).toBeCloseTo(0, 6);
    expect(camera[2]).toBeGreaterThan(2);
    expect(camera.every(Number.isFinite)).toBe(true);
  });
});
