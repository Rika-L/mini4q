import { describe, expect, it } from "vitest";
import type { KLVisualScene } from "../jiangmen/types";
import { VehicleSimulation } from "./vehicle";

function emptyScene(): KLVisualScene {
  return {
    faces: [],
    lines: [],
    ground: [],
    supports: [],
    labels: [],
    difficultyLabels: [],
    roadPrints: [],
    bounds: { minX: 0, maxX: 0, minY: 0, maxY: 0 },
    extents: {},
    moduleCount: 0,
    crossings: [],
    cliffCuts: [],
  } as KLVisualScene;
}

describe("S1091 airborne params", () => {
  it("keeps the car state finite when gravity is non-finite", () => {
    const vehicle = new VehicleSimulation(emptyScene(), { gravity: Number.NaN });
    vehicle.reset({ x: 0, y: 5, z: 0 }, 0);
    vehicle.setPlaying(true);
    for (let step = 0; step < 30; step++) vehicle.update(1 / 60);
    const state = vehicle.getState();
    for (const [key, value] of Object.entries({
      ...state.position,
      ...state.velocity,
      yaw: state.yaw,
      speed: state.speed,
      distance: state.distance,
      time: state.time,
    })) {
      expect(Number.isFinite(value), `${key} was ${value}`).toBe(true);
    }
  });
});
