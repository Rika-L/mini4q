import { describe, expect, it } from "vitest";
import { stateQuaternion } from "./vehicle";
import type { VehicleState } from "./freebody-types";

const validState: VehicleState = {
  position: { x: 0, y: 0, z: 0 },
  velocity: { x: 0, y: 0, z: 0 },
  yaw: Math.PI / 2,
  yawRate: 0,
  pitch: 0.1,
  roll: -0.2,
  grounded: true,
  airborneTime: 0,
  speed: 0,
  distance: 0,
  time: 0,
  uid: null,
  laneIndex: null,
  surfaceY: 0,
  guideYawDelta: 0,
  wallVelocityYawDelta: 0,
  wallTangentYawDelta: 0,
  wallContacts: 0,
  wallImpulse: 0,
  guideSuppressed: false,
  lateralGripLimit: 0,
  slipping: false,
  braking: false,
};

describe("stateQuaternion malformed state", () => {
  it("falls back to an identity quaternion without throwing for non-object states", () => {
    for (const bad of [null, undefined, 42, "up"]) {
      expect(() => stateQuaternion(bad as never)).not.toThrow();
      const quaternion = stateQuaternion(bad as never);
      expect(quaternion[0]).toBeCloseTo(0, 9);
      expect(quaternion[1]).toBeCloseTo(0, 9);
      expect(quaternion[2]).toBeCloseTo(0, 9);
      expect(quaternion[3]).toBeCloseTo(1, 9);
    }
  });

  it("keeps the normal orientation for a valid state", () => {
    const quaternion = stateQuaternion({ ...validState, pitch: 0, roll: 0 });
    expect(quaternion[1]).toBeCloseTo(Math.SQRT1_2, 5);
    expect(quaternion[3]).toBeCloseTo(Math.SQRT1_2, 5);
  });
});
