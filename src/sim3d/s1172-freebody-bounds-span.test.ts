import { describe, expect, it } from "vitest";
import type { VisualBounds } from "@/render3d/visual-geometry";
import { freebodyBoundsSpan } from "./freebody-scene";

describe("S1172 freebody bounds span", () => {
  it("falls back to a finite span when finite bounds overflow on subtraction", () => {
    const bounds: VisualBounds = {
      minX: -Number.MAX_VALUE,
      maxX: Number.MAX_VALUE,
      minY: -Number.MAX_VALUE,
      maxY: Number.MAX_VALUE,
      minZ: -Number.MAX_VALUE,
      maxZ: Number.MAX_VALUE,
    };
    const span = freebodyBoundsSpan(bounds);
    expect(Number.isFinite(span)).toBe(true);
    expect(span).toBeGreaterThanOrEqual(1);
  });

  it("keeps the existing span for ordinary bounds", () => {
    const bounds: VisualBounds = {
      minX: -2,
      maxX: 4,
      minY: -1,
      maxY: 3,
      minZ: -5,
      maxZ: 7,
    };
    expect(freebodyBoundsSpan(bounds)).toBe(12);
  });
});
