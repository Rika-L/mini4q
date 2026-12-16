import { describe, expect, it } from "vitest";
import { DEFAULT_PHYSICS_PARAMS } from "./freebody-types";
import { stepDynamics } from "./vehicle-dynamics";

const base = {
  forwardSpeed: 1,
  lateralSpeed: 0,
  yawRate: 0,
  wheelbase: 0.09,
  powered: false,
  braking: false,
  surface: null,
  dt: 1 / 240,
};

describe("S1109 stepDynamics rolling resistance sign", () => {
  it("does not accelerate a coasting car when rollingResistance is negative", () => {
    const result = stepDynamics({
      ...base,
      params: { ...DEFAULT_PHYSICS_PARAMS, rollingResistance: -0.5 },
    });
    expect(result.forwardSpeed).toBeLessThanOrEqual(base.forwardSpeed);
  });
});
