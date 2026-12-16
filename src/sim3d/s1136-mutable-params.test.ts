import { describe, expect, it } from "vitest";
import { DEFAULT_PHYSICS_PARAMS } from "./freebody-types";
import { VehicleSimulation } from "./vehicle";

describe("S1136 mutable params patch", () => {
  it("applies changes when a caller mutates and reuses the same patch object", () => {
    const vehicle = new VehicleSimulation({ faces: [] } as never);
    const patch = { ...DEFAULT_PHYSICS_PARAMS };
    vehicle.setParams(patch);
    patch.engineForce = 5;
    vehicle.setParams(patch);
    const dynamics = (vehicle as unknown as { params: typeof patch }).params;
    expect(dynamics.engineForce).toBe(5);
  });
});
