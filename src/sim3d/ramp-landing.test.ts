import type { KLVisualScene } from "../jiangmen/types";
import { describe, expect, it } from "vitest";
import { CorridorGuide } from "./corridor";
import { startPoseForLane, VehicleSimulation } from "./vehicle";

function downhillScene(): KLVisualScene {
  const faces = [] as KLVisualScene["faces"];
  for (let index = -10; index < 400; index++) {
    const x0 = index * 0.5;
    const x1 = x0 + 0.5;
    const y0 = Math.max(0, -x0) * 0.2;
    const y1 = Math.max(0, -x1) * 0.2;
    faces.push({
      type: "road", moduleId: `road-${index}`, laneIndex: 2, drivable: true, color: "#fff",
      points: [
        { x: x0 * 100, y: -50, z: y0 * 100 }, { x: x1 * 100, y: -50, z: y1 * 100 },
        { x: x1 * 100, y: 50, z: y1 * 100 }, { x: x0 * 100, y: 50, z: y0 * 100 },
      ],
    });
  }
  return {
    faces, lines: [], ground: [], supports: [], labels: [], difficultyLabels: [], roadPrints: [],
    bounds: { minX: -2000, maxX: 2000, minY: -100, maxY: 100 },
    extents: {}, moduleCount: 1, crossings: [], cliffCuts: [],
  } as KLVisualScene;
}

describe("downhill ramp landing", () => {
  it("settles onto flat road without launching or reversing", () => {
    const scene = downhillScene();
    const vehicle = new VehicleSimulation(scene, {}, CorridorGuide.build(scene));
    vehicle.reset({ x: -4, y: 0.845, z: 0 }, Math.PI / 2);
    vehicle.setPlaying(true);
    let maxHeight = -Infinity;
    let maxAirborne = 0;
    let reverseFrames = 0;
    for (let step = 0; step < 15 * 60; step++) {
      const events = vehicle.update(1 / 60);
      const state = vehicle.getState();
      maxHeight = Math.max(maxHeight, state.position.y);
      if (!state.grounded) maxAirborne = Math.max(maxAirborne, state.airborneTime);
      const forwardSpeed = state.velocity.x * Math.sin(state.yaw) + state.velocity.z * Math.cos(state.yaw);
      if (forwardSpeed < -0.1) reverseFrames++;
      if (events.some((event) => event.type === "landing")) {
        expect(state.position.y).toBeLessThan(0.6);
      }
    }
    const state = vehicle.getState();
    expect(maxHeight, "does not launch above the ramp").toBeLessThan(0.9);
    expect(maxAirborne, "brief airborne gaps only").toBeLessThan(0.3);
    expect(reverseFrames, "no sustained reverse").toBeLessThan(30);
    expect(state.distance, "keeps moving").toBeGreaterThan(10);
  }, 60000);
});
