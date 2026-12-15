import { describe, expect, it } from "vitest";
import { surfaceFrame } from "./vehicle-dynamics";

describe("surfaceFrame malformed normal", () => {
  it("falls back to flat surface without throwing for non-object normals", () => {
    const flat = surfaceFrame({ x: 0, y: 1, z: 0 }, 0.5);
    for (const bad of [null, undefined, 42, "up"]) {
      expect(() => surfaceFrame(bad as never, 0.5)).not.toThrow();
      const frame = surfaceFrame(bad as never, 0.5);
      expect(frame.normal.x).toBeCloseTo(flat.normal.x, 9);
      expect(frame.normal.y).toBeCloseTo(flat.normal.y, 9);
      expect(frame.normal.z).toBeCloseTo(flat.normal.z, 9);
      expect(frame.slope).toBeCloseTo(flat.slope, 9);
      expect(frame.lateralNormal).toBeCloseTo(flat.lateralNormal, 9);
      expect(frame.lateralSlope).toBeCloseTo(flat.lateralSlope, 9);
    }
  });
});
