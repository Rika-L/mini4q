import { describe, expect, it } from "vitest";
import type { VisualBounds } from "@/render3d/visual-geometry";
import { freebodyBoundsSpan } from "./freebody-scene";

const ordinary: VisualBounds = { minX: -2, maxX: 4, minY: -1, maxY: 3, minZ: -5, maxZ: 7 };

describe("S1211 freebody bounds span malformed axes", () => {
  it("falls back to the unit span when any horizontal bound is non-finite", () => {
    const cases: Array<[keyof VisualBounds, number]> = [
      ["maxX", Number.NaN],
      ["minZ", Number.POSITIVE_INFINITY],
      ["maxZ", Number.NEGATIVE_INFINITY],
    ];
    for (const [key, bad] of cases) {
      const bounds = { ...ordinary, [key]: bad };
      expect(freebodyBoundsSpan(bounds), key).toBe(1);
    }
  });

  it("keeps the existing span for ordinary bounds", () => {
    expect(freebodyBoundsSpan(ordinary)).toBe(12);
  });
});
