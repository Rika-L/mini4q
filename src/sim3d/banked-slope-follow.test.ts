import { describe, expect, it } from "vitest";
import { surfaceFrame } from "./vehicle-dynamics";
import { surfaceFollowRate } from "./vehicle";

describe("banked surface following", () => {
  it("includes lateral height change when following a banked road", () => {
    const grade = 0.1;
    const normal = { x: 0, y: 1 / Math.sqrt(1 + grade ** 2), z: -grade / Math.sqrt(1 + grade ** 2) };
    const surface = surfaceFrame(normal, Math.PI / 2);
    // A pure cross-slope has no height change along travel.
    expect(surfaceFollowRate(2, surface)).toBeCloseTo(0, 6);

    // Road height rises toward +Z, so at this heading "right" is -Z and a
    // positive lateral speed travels downhill. The follow rate must be
    // negative, matching the falling road surface instead of floating above
    // or clipping through it.
    expect(surfaceFollowRate(0, surface, 2)).toBeLessThan(-0.15);
  });

  it("非有限速度与坡度回退为零，不给车辆注入 NaN 垂直速度", () => {
    const flat = surfaceFrame({ x: 0, y: 1, z: 0 }, 0);
    for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      expect(surfaceFollowRate(bad, flat)).toBe(0);
      expect(surfaceFollowRate(1, flat, bad)).toBe(0);
      expect(surfaceFollowRate(1, { ...flat, slope: bad })).toBe(0);
      expect(surfaceFollowRate(1, { ...flat, lateralSlope: bad }, 1)).toBe(0);
    }
  });

  it("损坏的路面对象按零坡度处理，不让跟随速度抛错", () => {
    for (const bad of [null, undefined, 42]) {
      expect(() => surfaceFollowRate(1, bad as never)).not.toThrow();
      expect(surfaceFollowRate(1, bad as never)).toBe(0);
    }
  });
});
