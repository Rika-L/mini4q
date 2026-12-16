import { describe, expect, it } from "vitest";
import { initialCamera } from "./track-scene";
import type { FaceBounds } from "./geometry";

describe("S1190 initial camera extreme bounds", () => {
  it("keeps the target finite for extreme finite horizontal bounds", () => {
    const bounds: FaceBounds = {
      minX: -Number.MAX_VALUE,
      maxX: Number.MAX_VALUE,
      minZ: -Number.MAX_VALUE,
      maxZ: Number.MAX_VALUE,
      maxY: 0,
    };
    const camera = initialCamera(bounds, [0, 0, 0]);
    expect(camera.every(Number.isFinite)).toBe(true);
  });

  it("keeps the existing camera for ordinary bounds", () => {
    const bounds: FaceBounds = { minX: -2, maxX: 4, minZ: -1, maxZ: 5, maxY: 3 };
    const camera = initialCamera(bounds, [1, 0, 2]);
    expect(camera.every(Number.isFinite)).toBe(true);
    expect(camera[0]).toBeGreaterThan(1);
    expect(camera[2]).toBeGreaterThan(2);
  });
});
