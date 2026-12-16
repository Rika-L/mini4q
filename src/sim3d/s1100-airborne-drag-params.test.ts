import { describe, expect, it } from "vitest";
import type { KLVisualScene } from "../jiangmen/types";
import { VehicleSimulation } from "./vehicle";

function flatRoadScene(): KLVisualScene {
  return {
    faces: [{
      type: "road",
      moduleId: "road",
      color: "#fff",
      points: [
        { x: -100, y: -100, z: 0 },
        { x: 100, y: -100, z: 0 },
        { x: 100, y: 100, z: 0 },
        { x: -100, y: 100, z: 0 },
      ],
    }],
    lines: [], ground: [], supports: [], labels: [], difficultyLabels: [], roadPrints: [],
    bounds: { minX: -200, maxX: 200, minY: -100, maxY: 200 },
    extents: {}, moduleCount: 1, crossings: [], cliffCuts: [],
  } as KLVisualScene;
}

function runAirborneWithParams(params: Record<string, number>) {
  const vehicle = new VehicleSimulation(flatRoadScene(), params);
  vehicle.reset({ x: 0, y: 2, z: 0 }, 0);
  const internal = vehicle as unknown as { state: { velocity: { x: number; z: number } } };
  internal.state.velocity.x = 0.5;
  internal.state.velocity.z = 0.5;
  for (let step = 0; step < 30; step++) vehicle.update(1 / 60);
  return vehicle.getState();
}

describe("S1100 airborne drag params", () => {
  it("keeps velocity finite when massKg is non-finite", () => {
    const state = runAirborneWithParams({ massKg: Number.NaN });
    expect(Number.isFinite(state.velocity.x)).toBe(true);
    expect(Number.isFinite(state.velocity.z)).toBe(true);
  });

  it("keeps velocity finite when dragCoefficient is non-finite", () => {
    const state = runAirborneWithParams({ dragCoefficient: Number.POSITIVE_INFINITY });
    expect(Number.isFinite(state.velocity.x)).toBe(true);
    expect(Number.isFinite(state.velocity.z)).toBe(true);
    expect(Math.hypot(state.velocity.x, state.velocity.z)).toBeGreaterThan(0.1);
  });
});
