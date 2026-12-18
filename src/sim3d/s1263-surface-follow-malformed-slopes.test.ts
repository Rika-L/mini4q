import { describe, expect, it } from "vitest";
import { surfaceFollowRate } from "./vehicle";

function hostileSurface(property: string): { slope: number; lateralSlope: number } {
  return new Proxy({ slope: 0.5, lateralSlope: 0.2 }, {
    get(target, key) {
      if (key === property) throw new Error(`bad ${property}`);
      return (target as Record<string, unknown>)[key as string];
    },
  });
}

describe("S1263 surface follow malformed slopes", () => {
  it.each(["slope", "lateralSlope"])("tolerates a throwing %s getter", (property) => {
    expect(() => surfaceFollowRate(1, hostileSurface(property), 0.5)).not.toThrow();
    expect(Number.isFinite(surfaceFollowRate(1, hostileSurface(property), 0.5))).toBe(true);
  });

  it("tolerates non-object surfaces", () => {
    for (const bad of [null, undefined, 42, "surface"]) {
      expect(() => surfaceFollowRate(1, bad as never)).not.toThrow();
      expect(surfaceFollowRate(1, bad as never)).toBe(0);
    }
  });

  it("keeps ordinary slope following", () => {
    expect(surfaceFollowRate(2, { slope: 0.5 })).toBeCloseTo(-0.55, 6);
  });
});

