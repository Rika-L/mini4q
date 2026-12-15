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
  params: DEFAULT_PHYSICS_PARAMS,
  dt: 1 / 240,
};

describe("stepDynamics malformed surface frame", () => {
  it("falls back to flat surface without throwing when normal is missing or malformed", () => {
    const malformed = [
      null,
      undefined,
      42,
      { normal: null },
      { normal: 42 },
      { normal: "up" },
      { normal: { x: 0, z: 0 } },
    ];
    for (const surface of malformed) {
      let result: ReturnType<typeof stepDynamics>;
      expect(() => { result = stepDynamics({ ...base, surface } as never); }, `surface=${JSON.stringify(surface)}`).not.toThrow();
      result!;
      const flat = stepDynamics({ ...base, surface: null });
      expect(stepDynamics({ ...base, surface } as never).forwardSpeed, `surface=${JSON.stringify(surface)}`).toBeCloseTo(flat.forwardSpeed, 9);
      expect(stepDynamics({ ...base, surface } as never).lateralAcceleration, `surface=${JSON.stringify(surface)}`).toBeCloseTo(flat.lateralAcceleration, 9);
    }
  });
});
