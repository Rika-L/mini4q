import { describe, expect, it } from "vitest";
import { DEFAULT_PHYSICS_PARAMS } from "./freebody-types";
import { stepDynamics, type DynamicsInput } from "./vehicle-dynamics";

const baseInput: DynamicsInput = {
  forwardSpeed: 2,
  lateralSpeed: 0.01,
  yawRate: 0,
  wheelbase: 0.09,
  powered: true,
  braking: false,
  surface: null,
  params: DEFAULT_PHYSICS_PARAMS,
  dt: 1 / 240,
};

describe("S1076 stepDynamics wheelbase", () => {
  it("keeps yaw acceleration finite for a corrupt wheelbase", () => {
    const fallback = stepDynamics({ ...baseInput, wheelbase: 0.05 }).yawAcceleration;
    for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      const result = stepDynamics({ ...baseInput, wheelbase: bad });
      expect(result.yawAcceleration).toBeCloseTo(fallback, 9);
      expect(Number.isFinite(result.yawAcceleration)).toBe(true);
    }
  });
});
