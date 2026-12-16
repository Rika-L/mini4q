import { describe, expect, it } from "vitest";
import { safeBoundsSpan } from "./visual-scene";
import type { VisualBounds } from "./visual-geometry";

describe("S1175 safe visual bounds span", () => {
  it("keeps the span finite for extreme finite bounds", () => {
    const bounds: VisualBounds = {
      minX: -Number.MAX_VALUE,
      maxX: Number.MAX_VALUE,
      minY: -Number.MAX_VALUE,
      maxY: Number.MAX_VALUE,
      minZ: -Number.MAX_VALUE,
      maxZ: Number.MAX_VALUE,
    };
    const span = safeBoundsSpan(bounds);
    expect(Number.isFinite(span)).toBe(true);
    expect(span).toBeGreaterThan(0);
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
    expect(safeBoundsSpan(bounds)).toBe(12);
  });
});
