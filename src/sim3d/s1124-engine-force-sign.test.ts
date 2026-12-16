import { describe, expect, it } from "vitest";
import { DEFAULT_PHYSICS_PARAMS } from "./freebody-types";
import { stepDynamics } from "./vehicle-dynamics";

const base = {
  forwardSpeed: 0,
  lateralSpeed: 0,
  yawRate: 0,
  wheelbase: 0.09,
  powered: true,
  braking: false,
  surface: null,
  dt: 1 / 240,
};

describe("S1124 stepDynamics engine force sign", () => {
  it("does not reverse a powered car at rest when engineForce is negative", () => {
    const result = stepDynamics({
      ...base,
      params: { ...DEFAULT_PHYSICS_PARAMS, engineForce: -1.6, stallForce: 1.6 },
    });
    expect(result.forwardSpeed).toBeGreaterThanOrEqual(0);
  });
});
