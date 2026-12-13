import { describe, expect, it } from "vitest";
import { analyzeTrack } from "../core/geom";
import { trackSchema } from "../core/model/schema";
import { buildVisualScene } from "../jiangmen/adapter";
import { CorridorGuide } from "./corridor";
import { startPoseForLane, VehicleSimulation } from "./vehicle";
import track111 from "./fixtures/track-111.json";

const track = trackSchema.parse(track111);
const scene = buildVisualScene(analyzeTrack(track).layout, "height");
const startUid = track.pieces.find((piece) => piece.defId.startsWith("start"))?.uid;

/** A wheeled mini car must never end up travelling backwards for long. */
describe("no sustained reverse travel", () => {
  const longRun = process.env.SIM_LONG_RUN === "1" ? it : it.skip;
  longRun("recovers from low-speed wall crawls on every lane", () => {
    for (const lane of [0, 1]) {
      const pose = startPoseForLane(scene, lane, { startUid })!;
      const guide = CorridorGuide.buildFromStartFace(scene, startUid, lane);
      const vehicle = new VehicleSimulation(scene, {}, guide);
      vehicle.reset(pose.position, pose.yaw);
      vehicle.setPlaying(true);
      let lowRun = 0;
      let longestLowRun = 0;
      for (let step = 0; step < 185 * 60; step++) {
        vehicle.update(1 / 60);
        const state = vehicle.getState();
        if (state.speed < 0.6) {
          lowRun++;
          longestLowRun = Math.max(longestLowRun, lowRun);
        } else lowRun = 0;
      }
      expect(longestLowRun, `lane ${lane} low-speed frames`).toBeLessThan(120);
      expect(vehicle.getState().distance, `lane ${lane} distance`).toBeGreaterThan(300);
    }
  }, 300000);

  it("keeps every lane aligned with its direction of travel", () => {
    for (let lane = 0; lane < 5; lane++) {
      const pose = startPoseForLane(scene, lane, { startUid })!;
      const guide = CorridorGuide.buildFromStartFace(scene, startUid, lane);
      const vehicle = new VehicleSimulation(scene, {}, guide);
      vehicle.reset(pose.position, pose.yaw);
      vehicle.setPlaying(true);
      let reverseFrames = 0;
      let longestReverse = 0;
      let run = 0;
      for (let step = 0; step < 16 * 60; step++) {
        vehicle.update(1 / 60);
        const state = vehicle.getState();
        const forwardX = Math.sin(state.yaw);
        const forwardZ = Math.cos(state.yaw);
        const forwardSpeed = state.velocity.x * forwardX + state.velocity.z * forwardZ;
        if (forwardSpeed < -0.1) {
          reverseFrames++;
          run++;
          longestReverse = Math.max(longestReverse, run);
        } else {
          run = 0;
        }
      }
      expect(reverseFrames, `lane ${lane} reverse frames`).toBeLessThan(30);
      expect(longestReverse, `lane ${lane} longest reverse run`).toBeLessThan(30);
      expect(vehicle.getState().distance, `lane ${lane} progress`).toBeGreaterThan(10);
    }
  }, 300000);
});
