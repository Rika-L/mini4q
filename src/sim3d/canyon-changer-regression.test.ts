import { describe, expect, it } from "vitest";
import { analyzeTrack } from "../core/geom";
import { trackSchema } from "../core/model/schema";
import { buildVisualScene } from "../jiangmen/adapter";
import canyon from "./fixtures/original-canyon-echo.json";
import { CorridorGuide } from "./corridor";
import type { PhysicsParams } from "./freebody-types";
import { startPoseForLane, VehicleSimulation } from "./vehicle";

const track = trackSchema.parse(canyon);
const scene = buildVisualScene(analyzeTrack(track).layout, "height");
const startUid = "original-canyon-echo-0";
const changerUid = "original-canyon-echo-1";

describe("real canyon lightning changer", () => {
  it("lets every lane traverse with extreme tuning sliders", () => {
    const layouts: Array<{ name: string; params: Partial<PhysicsParams> }> = [
      { name: "slow motor", params: { engineForce: 0.1, maxSpeed: 1 } },
      { name: "fast motor", params: { engineForce: 8, stallForce: 8, maxSpeed: 15 } },
      { name: "low grip", params: { lateralGripMu: 0.2, wheelGrip: 1, frictionCircleStrength: 1 } },
      { name: "sticky walls", params: { wallFriction: 0.1, wallAssist: 0 } },
    ];
    for (const layout of layouts) {
      for (let lane = 0; lane < 5; lane++) {
        const pose = startPoseForLane(scene, lane, { startUid })!;
        const guide = CorridorGuide.buildFromStartFace(scene, startUid, lane);
        const vehicle = new VehicleSimulation(scene, layout.params, guide);
        vehicle.reset(pose.position, pose.yaw);
        vehicle.setPlaying(true);
        let changerFrames = 0;
        let maxChangerRun = 0;
        let changerRun = 0;
        for (let step = 0; step < 12 * 60; step++) {
          vehicle.update(1 / 60);
          const state = vehicle.getState();
          if (state.uid === changerUid) {
            changerFrames++;
            changerRun++;
            maxChangerRun = Math.max(maxChangerRun, changerRun);
          } else {
            changerRun = 0;
          }
        }
        expect(changerFrames, `${layout.name} lane ${lane} reaches the changer`).toBeGreaterThan(0);
        expect(maxChangerRun, `${layout.name} lane ${lane} crosses promptly`).toBeLessThan(300);
      }
    }
  }, 240000);

  it("lets every lane traverse the changer without falling or stalling", () => {
    for (let lane = 0; lane < 5; lane++) {
      const pose = startPoseForLane(scene, lane, { startUid })!;
      const guide = CorridorGuide.buildFromStartFace(scene, startUid, lane);
      const vehicle = new VehicleSimulation(scene, {}, guide);
      vehicle.reset(pose.position, pose.yaw);
      vehicle.setPlaying(true);

      let changerFrames = 0;
      let airborneInChanger = 0;
      let longestStall = 0;
      let stall = 0;
      let leftChanger = false;
      for (let step = 0; step < 8 * 60; step++) {
        vehicle.update(1 / 60);
        const state = vehicle.getState();
        if (state.uid === changerUid) {
          changerFrames++;
          if (!state.grounded) airborneInChanger++;
          if (Math.hypot(state.velocity.x, state.velocity.z) < 0.2) {
            stall++;
            longestStall = Math.max(longestStall, stall);
          } else {
            stall = 0;
          }
        } else if (changerFrames > 0) {
          leftChanger = true;
          break;
        }
      }

      expect(changerFrames, `lane ${lane} reaches the changer`).toBeGreaterThan(0);
      expect(leftChanger, `lane ${lane} exits the changer`).toBe(true);
      expect(airborneInChanger, `lane ${lane} stays grounded in the changer`).toBe(0);
      expect(longestStall, `lane ${lane} never stalls in the changer`).toBeLessThan(60);
    }
  }, 120000);

  it("keeps circulating through the changer on later laps", () => {
    for (let lane = 0; lane < 5; lane++) {
      const pose = startPoseForLane(scene, lane, { startUid })!;
      const guide = CorridorGuide.buildFromStartFace(scene, startUid, lane);
      const vehicle = new VehicleSimulation(scene, {}, guide);
      vehicle.reset(pose.position, pose.yaw);
      vehicle.setPlaying(true);

      let previousTime = 0;
      let respawns = 0;
      for (let step = 0; step < 60 * 60; step++) {
        vehicle.update(1 / 60);
        const state = vehicle.getState();
        if (state.time + 0.1 < previousTime) respawns++;
        previousTime = state.time;
      }
      const final = vehicle.getState();
      expect(respawns, `lane ${lane} never respawns while circulating`).toBe(0);
      expect(final.distance, `lane ${lane} keeps circulating`).toBeGreaterThan(50);
    }
  }, 300000);
});
