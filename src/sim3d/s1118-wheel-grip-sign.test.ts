import { describe, expect, it } from "vitest";
import { DEFAULT_PHYSICS_PARAMS } from "./freebody-types";
import { stepDynamics } from "./vehicle-dynamics";

const base = {
  forwardSpeed: 1,
  lateralSpeed: 0.1,
  yawRate: 0,
  wheelbase: 0.09,
  powered: false,
  braking: false,
  surface: null,
  dt: 1 / 240,
};

describe("S1118 stepDynamics wheel grip sign", () => {
  it("dissipates lateral slip rather than amplifying it when wheelGrip is negative", () => {
    const result = stepDynamics({
      ...base,
      params: { ...DEFAULT_PHYSICS_PARAMS, wheelGrip: -9 },
    });
    expect(Math.abs(result.lateralSpeed)).toBeLessThanOrEqual(Math.abs(base.lateralSpeed) + 1e-9);
  });
});
