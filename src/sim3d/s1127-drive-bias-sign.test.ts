import { describe, expect, it } from "vitest";
import { DEFAULT_PHYSICS_PARAMS } from "./freebody-types";
import { stepDynamics } from "./vehicle-dynamics";

const base = {
  forwardSpeed: 0,
  lateralSpeed: 2,
  yawRate: 0,
  wheelbase: 0.09,
  powered: true,
  braking: false,
  surface: null,
  dt: 1 / 240,
};

describe("S1127 stepDynamics driveBias sign", () => {
  it("does not gain lateral grip under power when driveBias is negative", () => {
    const reference = stepDynamics({
      ...base,
      params: { ...DEFAULT_PHYSICS_PARAMS, driveBias: 0 },
    });
    const negative = stepDynamics({ ...base, params: { ...DEFAULT_PHYSICS_PARAMS, driveBias: -1 } });
    expect(negative.lateralGripLimit).toBeCloseTo(reference.lateralGripLimit, 9);
  });
});
