import { describe, expect, it } from "vitest";
import { DEFAULT_PHYSICS_PARAMS, type PhysicsParams } from "./freebody-types";
import { VehicleSimulation } from "./vehicle";

const paramsOf = (vehicle: VehicleSimulation): PhysicsParams =>
  (vehicle as unknown as { params: PhysicsParams }).params;

describe("S1226 constructor params malformed", () => {
  it("falls back to defaults for non-finite constructor fields", () => {
    const vehicle = new VehicleSimulation({ faces: [] } as never, {
      engineForce: Number.NaN,
      maxSpeed: Number.POSITIVE_INFINITY,
      gravity: Number.NEGATIVE_INFINITY,
      brakeForce: "8" as never,
      rollingResistance: 0.02,
    });

    const params = paramsOf(vehicle);
    expect(params.engineForce).toBe(DEFAULT_PHYSICS_PARAMS.engineForce);
    expect(params.maxSpeed).toBe(DEFAULT_PHYSICS_PARAMS.maxSpeed);
    expect(params.gravity).toBe(DEFAULT_PHYSICS_PARAMS.gravity);
    expect(params.brakeForce).toBe(DEFAULT_PHYSICS_PARAMS.brakeForce);
    expect(params.rollingResistance).toBe(0.02);
  });

  it("tolerates a throwing getter or ownKeys trap in constructor params", () => {
    const hostile = new Proxy({ engineForce: 99 }, {
      ownKeys() { throw new Error("bad keys"); },
      getOwnPropertyDescriptor() { return undefined; },
      get(_target, key) { return key === "engineForce" ? 99 : undefined; },
    });
    expect(() => new VehicleSimulation({ faces: [] } as never, hostile as never)).not.toThrow();
    expect(paramsOf(new VehicleSimulation({ faces: [] } as never, hostile as never)).engineForce)
      .toBe(DEFAULT_PHYSICS_PARAMS.engineForce);

    const throwing = new Proxy({ ...DEFAULT_PHYSICS_PARAMS }, {
      get(target, key) {
        if (key === "engineForce") throw new Error("bad getter");
        return target[key as keyof PhysicsParams];
      },
    });
    expect(() => new VehicleSimulation({ faces: [] } as never, throwing)).not.toThrow();
    expect(paramsOf(new VehicleSimulation({ faces: [] } as never, throwing)).engineForce)
      .toBe(DEFAULT_PHYSICS_PARAMS.engineForce);
  });

  it("keeps finite vehicle params through a full physics step", () => {
    const hostile = new Proxy({ ...DEFAULT_PHYSICS_PARAMS, maxSpeed: Number.NaN, engineForce: 2.5 }, {
      get(target, key) {
        if (key === "maxSpeed") throw new Error("bad getter");
        return target[key as keyof PhysicsParams];
      },
    });
    const vehicle = new VehicleSimulation({ faces: [] } as never, hostile);
    vehicle.setPowered(true);
    expect(() => vehicle.update(1 / 60)).not.toThrow();

    const state = vehicle.getState();
    for (const value of [state.position.x, state.position.y, state.position.z, state.speed, state.time]) {
      expect(Number.isFinite(value)).toBe(true);
    }
    expect(paramsOf(vehicle).engineForce).toBe(2.5);
  });
});
