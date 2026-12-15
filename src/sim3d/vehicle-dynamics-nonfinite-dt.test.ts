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
  params: DEFAULT_PHYSICS_PARAMS,
};

const outputs = [
  "forwardSpeed",
  "lateralSpeed",
  "yawAcceleration",
  "longitudinalAcceleration",
  "lateralAcceleration",
  "lateralGripLimit",
] as const;

describe("stepDynamics non-finite dt", () => {
  it.each([Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY])(
    "keeps every output finite for dt=%s",
    (badDt) => {
      const result = stepDynamics({ ...base, dt: badDt });
      for (const key of outputs) {
        expect(Number.isFinite(result[key]), `${key} was ${result[key]}`).toBe(true);
      }
      expect(typeof result.slipping).toBe("boolean");
    },
  );
});
