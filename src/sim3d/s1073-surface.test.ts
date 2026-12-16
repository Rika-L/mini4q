import { describe, expect, it } from "vitest";
import { surfaceFollowRate } from "./vehicle";

describe("S1073 surfaceFollowRate", () => {
  it("sanitizes a non-finite lateral slope instead of zeroing the whole rate", () => {
    expect(surfaceFollowRate(2, { slope: -0.25, lateralSlope: Number.NaN }, 0.5)).toBeCloseTo(0.5, 9);
  });
});
