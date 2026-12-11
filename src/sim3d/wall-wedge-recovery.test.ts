import { describe, expect, it } from "vitest";
import type { KLVisualScene } from "../jiangmen/types";
import { CollisionWorld } from "./collision";
import { CorridorGuide } from "./corridor";
import { VehicleSimulation } from "./vehicle";

function corridorScene(): KLVisualScene {
  const road = (z: number) => ({
    type: "road" as const, moduleId: "road", laneIndex: 2, drivable: true, color: "#fff",
    points: [
      { x: -100, y: z - 30, z: 0 }, { x: 400, y: z - 30, z: 0 },
      { x: 400, y: z + 30, z: 0 }, { x: -100, y: z + 30, z: 0 },
    ],
  });
  const wall = (z: number) => ({
    type: "wall" as const, moduleId: "rail", laneIndex: null, color: "#fff",
    points: [
      { x: -100, y: z, z: -60 }, { x: -100, y: z, z: 60 },
      { x: 400, y: z, z: 60 }, { x: 400, y: z, z: -60 },
    ],
  });
  return {
    faces: [road(0), wall(-0.32), wall(0.32)],
    lines: [], ground: [], supports: [], labels: [], difficultyLabels: [], roadPrints: [],
    bounds: { minX: -200, maxX: 800, minY: -100, maxY: 100 },
    extents: {}, moduleCount: 1, crossings: [], cliffCuts: [],
  } as KLVisualScene;
}

describe("wall wedge recovery", () => {
  it("escapes a low-speed head-on wall wedge and resumes forward progress", () => {
    const scene = corridorScene();
    const guide = CorridorGuide.build(scene);
    const vehicle = new VehicleSimulation(scene, { engineForce: 0.15, maxSpeed: 1.2 }, guide);
    vehicle.reset({ x: 0.28, y: 0.045, z: 0 }, Math.PI / 2);
    vehicle.setPlaying(true);
    let contacts = 0;
    let maxX = 0.28;
    for (let step = 0; step < 20 * 60; step++) {
      vehicle.update(1 / 60);
      const state = vehicle.getState();
      if (state.wallContacts > 0) contacts++;
      maxX = Math.max(maxX, state.position.x);
    }
    const state = vehicle.getState();
    expect(contacts, "actually contacts the side rail").toBeGreaterThan(0);
    expect(maxX, "escapes the wedge").toBeGreaterThan(1);
    expect(state.distance, "keeps making progress").toBeGreaterThan(1);
    expect(Number.isFinite(state.position.x + state.position.y + state.position.z)).toBe(true);
  }, 30000);
});
