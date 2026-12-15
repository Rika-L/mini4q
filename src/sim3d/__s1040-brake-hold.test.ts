import { describe, expect, it } from "vitest";
import { DEFAULT_PHYSICS_PARAMS } from "./freebody-types";
import { stepDynamics, surfaceFrame } from "./vehicle-dynamics";

describe("S1040 stopped brake hold", () => {
  it("does not let a weak brake hold more downhill force than it can apply", () => {
    const params = { ...DEFAULT_PHYSICS_PARAMS, brakeForce: 0.2 };
    const slope = 0.3;
    const surface = surfaceFrame(
      { x: slope / Math.sqrt(1 + slope ** 2), y: 1 / Math.sqrt(1 + slope ** 2), z: 0 },
      Math.PI / 2,
    );

    let speed = 0;
    for (let step = 0; step < 60; step++) {
      speed = stepDynamics({
        forwardSpeed: speed,
        lateralSpeed: 0,
        yawRate: 0,
        wheelbase: 0.09,
        powered: false,
        braking: true,
        surface,
        params,
        dt: 1 / 240,
      }).forwardSpeed;
    }

    expect(speed, "weak brake cannot statically hold this grade").toBeGreaterThan(0.05);
  });
});
