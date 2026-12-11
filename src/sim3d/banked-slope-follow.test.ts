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

    // Sliding sideways down a cross-slope changes road height too. The old
    // forward-only follow rate returns zero here, which makes the free body
    // clip through or float above a bank the moment its path has lateral drift.
    // Sliding sideways across the bank also changes road height. The old
    // forward-only rate returns zero here, which makes the free body clip
    // through or float above a bank as soon as its path has lateral drift.
    expect(surfaceFollowRate(0, surface, 2)).toBeGreaterThan(0.15);
  });
});
