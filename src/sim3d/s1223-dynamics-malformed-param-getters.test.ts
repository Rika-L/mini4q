import { describe, expect, it } from "vitest";
import { DEFAULT_PHYSICS_PARAMS, type PhysicsParams } from "./freebody-types";
import { motorForce, stepDynamics, type DynamicsInput, type DynamicsOutput } from "./vehicle-dynamics";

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

function throwingParams(property: keyof PhysicsParams): PhysicsParams {
  return new Proxy({ ...DEFAULT_PHYSICS_PARAMS }, {
    get(target, key) {
      if (key === property) throw new Error(`bad ${String(key)}`);
      return target[key as keyof PhysicsParams];
    },
  });
}

describe("S1223 dynamics malformed param getters", () => {
  const keys: Array<keyof PhysicsParams> = [
    "maxSpeed", "engineForce", "stallForce", "rollingResistance", "dragCoefficient",
    "lateralGripMu", "wheelGrip", "gravity", "massKg", "driveBias", "wallFriction",
    "restitution", "wallAssist",
  ];
  for (const key of keys) {
    it(`stepDynamics tolerates a throwing ${key} getter`, () => {
      const params = throwingParams(key);
      let result: DynamicsOutput | undefined;
      expect(() => {
        result = stepDynamics({ ...baseInput, params });
      }).not.toThrow();
      for (const value of [
        result!.forwardSpeed, result!.lateralSpeed, result!.yawAcceleration,
        result!.longitudinalAcceleration, result!.lateralAcceleration, result!.lateralGripLimit,
      ]) {
        expect(Number.isFinite(value)).toBe(true);
      }
    });
  }

  it("motorForce tolerates a throwing engineForce getter", () => {
    expect(() => motorForce(throwingParams("engineForce"), 1, true)).not.toThrow();
    expect(Number.isFinite(motorForce(throwingParams("engineForce"), 1, true))).toBe(true);
  });
});
