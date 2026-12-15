import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { stateQuaternion } from "./vehicle";

describe("stateQuaternion", () => {
  it("maps yaw to the Y axis so a 90-degree turn does not flip the car", () => {
    const quaternion = stateQuaternion({
      position: { x: 0, y: 0, z: 0 },
      velocity: { x: 0, y: 0, z: 0 },
      yaw: Math.PI / 2,
      yawRate: 0,
      pitch: 0,
      roll: 0,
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
    });
    expect(quaternion[0]).toBeCloseTo(0, 5);
    expect(quaternion[1]).toBeCloseTo(Math.SQRT1_2, 5);
    expect(quaternion[2]).toBeCloseTo(0, 5);
    expect(quaternion[3]).toBeCloseTo(Math.SQRT1_2, 5);

    const q = new THREE.Quaternion(...quaternion);
    const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
    expect(forward.x).toBeCloseTo(1, 5);
    expect(forward.z).toBeCloseTo(0, 5);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(q);
    expect(up.y).toBeCloseTo(1, 5);
  });

  it("非有限姿态角按 0 处理，不产生 NaN 四元数", () => {
    const base = {
      position: { x: 0, y: 0, z: 0 },
      velocity: { x: 0, y: 0, z: 0 },
      yaw: 0.3,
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
    for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      for (const axis of ["yaw", "pitch", "roll"] as const) {
        const quaternion = stateQuaternion({ ...base, [axis]: bad });
        for (const component of quaternion) expect(Number.isFinite(component)).toBe(true);
        const length = Math.hypot(...quaternion);
        expect(length).toBeCloseTo(1, 5);
      }
    }
  });
});
