import { describe, expect, it } from "vitest";
import { DEFAULT_PHYSICS_PARAMS } from "./freebody-types";
import { stepDynamics, type DynamicsInput, type DynamicsOutput } from "./vehicle-dynamics";

const baseInput: DynamicsInput = {
  forwardSpeed: 1.4,
  lateralSpeed: 0.2,
  yawRate: 0.3,
  wheelbase: 0.09,
  powered: true,
  braking: false,
  surface: null,
  params: DEFAULT_PHYSICS_PARAMS,
  dt: 1 / 240,
};

function run(params: unknown): DynamicsOutput {
  return stepDynamics({ ...baseInput, params: params as DynamicsInput["params"] });
}

describe("stepDynamics malformed params", () => {
  it("falls back to default physics without throwing for non-object params", () => {
    const expected = run(DEFAULT_PHYSICS_PARAMS);
    for (const bad of [null, undefined, 42, "fast"]) {
      expect(() => run(bad)).not.toThrow();
      const result = run(bad);
      expect(result.forwardSpeed).toBeCloseTo(expected.forwardSpeed, 9);
      expect(result.lateralSpeed).toBeCloseTo(expected.lateralSpeed, 9);
      expect(result.yawAcceleration).toBeCloseTo(expected.yawAcceleration, 9);
      expect(result.longitudinalAcceleration).toBeCloseTo(expected.longitudinalAcceleration, 9);
      expect(result.lateralAcceleration).toBeCloseTo(expected.lateralAcceleration, 9);
      expect(result.lateralGripLimit).toBeCloseTo(expected.lateralGripLimit, 9);
      expect(result.slipping).toBe(expected.slipping);
    }
  });

  it("still honours a valid params object", () => {
    const result = run({ ...DEFAULT_PHYSICS_PARAMS, maxSpeed: 1 });
    expect(result.forwardSpeed).toBeLessThanOrEqual(1);
    expect(Number.isFinite(result.forwardSpeed)).toBe(true);
  });
});
