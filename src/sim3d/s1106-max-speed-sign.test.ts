import { describe, expect, it } from "vitest";
import { DEFAULT_PHYSICS_PARAMS } from "./freebody-types";
import { stepDynamics } from "./vehicle-dynamics";

const base = {
  forwardSpeed: 1,
  lateralSpeed: 0,
  yawRate: 0,
  wheelbase: 0.09,
  powered: true,
  braking: false,
  surface: null,
  dt: 1 / 240,
};

describe("S1106 stepDynamics maxSpeed sign", () => {
  it("treats a negative maxSpeed as zero rather than forcing a minimum speed", () => {
    const result = stepDynamics({
      ...base,
      forwardSpeed: 0,
      powered: false,
      params: { ...DEFAULT_PHYSICS_PARAMS, maxSpeed: -3.2 },
    });
    expect(Math.abs(result.forwardSpeed)).toBeLessThanOrEqual(0.001);
  });
});
