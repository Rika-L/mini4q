import { describe, expect, it } from "vitest";
import type { VisualBounds } from "@/render3d/visual-geometry";
import { freebodyBoundsCenter } from "./freebody-scene";

describe("S1169 freebody bounds center", () => {
  it("uses a finite midpoint for large finite bounds", () => {
    const bounds: VisualBounds = {
      minX: Number.MAX_VALUE,
      maxX: Number.MAX_VALUE,
      minY: Number.MAX_VALUE,
      maxY: Number.MAX_VALUE,
      minZ: Number.MAX_VALUE,
      maxZ: Number.MAX_VALUE,
    };
    const center = freebodyBoundsCenter(bounds);
    expect(center.every(Number.isFinite)).toBe(true);
  });
});
