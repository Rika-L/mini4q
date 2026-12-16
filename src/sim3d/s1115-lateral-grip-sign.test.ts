import { describe, expect, it } from "vitest";
import { DEFAULT_PHYSICS_PARAMS } from "./freebody-types";
import { stepDynamics } from "./vehicle-dynamics";

const base = {
  forwardSpeed: 0,
  lateralSpeed: 0,
  yawRate: 0,
  wheelbase: 0.09,
  powered: false,
  braking: false,
  surface: null,
  dt: 1 / 240,
};

describe("S1115 stepDynamics lateral grip sign", () => {
  it("does not drive a parked car when lateralGripMu is negative", () => {
    const result = stepDynamics({
      ...base,
      params: { ...DEFAULT_PHYSICS_PARAMS, lateralGripMu: -0.95 },
    });
    expect(Math.abs(result.forwardSpeed)).toBeLessThanOrEqual(0.001);
  });
});
