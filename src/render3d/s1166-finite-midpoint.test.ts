import { describe, expect, it } from "vitest";
import type { FaceBounds } from "./geometry";
import { boundsCenter } from "./track-scene";

describe("S1166 finite bounds midpoint", () => {
  it("keeps the camera target finite for large equal finite bounds", () => {
    const bounds: FaceBounds = {
      minX: Number.MAX_VALUE,
      maxX: Number.MAX_VALUE,
      minZ: Number.MAX_VALUE,
      maxZ: Number.MAX_VALUE,
      maxY: 0,
    };
    const center = boundsCenter(bounds);
    expect(center.every(Number.isFinite)).toBe(true);
  });
});
