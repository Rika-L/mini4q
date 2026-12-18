import { describe, expect, it } from "vitest";
import { VehicleSimulation } from "./vehicle";
import { DEFAULT_PHYSICS_PARAMS } from "./freebody-types";

describe("S1269 airborne gravity nonnegative", () => {
  it("does not launch the car upward with negative gravity tuning", () => {
    const vehicle = new VehicleSimulation({ faces: [] } as never, { ...DEFAULT_PHYSICS_PARAMS, gravity: -20 });
    vehicle.setPlaying(true);
    for (let i = 0; i < 60; i++) vehicle.update(1 / 60);
    expect(vehicle.getState().velocity.y).toBeLessThanOrEqual(1e-9);
  });

  it("keeps zero gravity inert instead of lifting the car", () => {
    const vehicle = new VehicleSimulation({ faces: [] } as never, { ...DEFAULT_PHYSICS_PARAMS, gravity: 0 });
    vehicle.setPlaying(true);
    for (let i = 0; i < 60; i++) vehicle.update(1 / 60);
    expect(vehicle.getState().velocity.y).toBeCloseTo(0, 6);
  });

  it("still pulls down with normal gravity", () => {
    const vehicle = new VehicleSimulation({ faces: [] } as never, { ...DEFAULT_PHYSICS_PARAMS, gravity: 9.81 });
    vehicle.setPlaying(true);
    for (let i = 0; i < 30; i++) vehicle.update(1 / 60);
    expect(vehicle.getState().velocity.y).toBeLessThan(0);
  });
});
