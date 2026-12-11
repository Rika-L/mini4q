import { describe, expect, it } from "vitest";
import { analyzeTrack } from "../core/geom";
import { trackSchema } from "../core/model/schema";
import { buildVisualScene } from "../jiangmen/adapter";
import { CorridorGuide } from "./corridor";
import { startPoseForLane, VehicleSimulation } from "./vehicle";

const pieces: Array<{ uid: string; defId: string }> = [
  { uid: "start", defId: "start-120" },
  { uid: "changer", defId: "lightning-dragon-changer" },
  { uid: "s1", defId: "straight-full" },
  { uid: "c1", defId: "corner-90" },
  { uid: "s2", defId: "straight-full" },
  { uid: "s3", defId: "straight-full" },
  { uid: "c2", defId: "corner-90" },
  { uid: "b1", defId: "straight-full" },
  { uid: "b2", defId: "straight-full" },
  { uid: "b3", defId: "straight-full" },
  { uid: "b4", defId: "straight-full" },
  { uid: "c3", defId: "corner-90" },
  { uid: "l1", defId: "straight-full" },
  { uid: "l2", defId: "straight-full" },
  { uid: "c4", defId: "corner-90" },
];

const track = trackSchema.parse({
  version: 1,
  id: "lightning-changer-closed-loop",
  name: "lightning changer closed loop",
  rails: 5,
  createdAt: "2026-12-12T00:00:00.000Z",
  updatedAt: "2026-12-12T00:00:00.000Z",
  pieces: pieces.map((piece) => ({ ...piece, turn: 0, flip: false, autoTurn: false })),
});

const scene = buildVisualScene(analyzeTrack(track).layout, "height");

describe("lightning changer in a closed loop", () => {
  it("lets every lane circulate without stalling in the changer", () => {
    for (let lane = 0; lane < 5; lane++) {
      const pose = startPoseForLane(scene, lane, { startUid: "start" })!;
      const guide = CorridorGuide.buildFromStartFace(scene, "start", lane);
      const vehicle = new VehicleSimulation(scene, {}, guide);
      vehicle.reset(pose.position, pose.yaw);
      vehicle.setPlaying(true);
      let changerFrames = 0;
      let longestStall = 0;
      let stall = 0;
      const distanceSamples: number[] = [];
      for (let step = 0; step < 40 * 60; step++) {
        vehicle.update(1 / 60);
        const state = vehicle.getState();
        distanceSamples.push(state.distance);
        if (state.uid !== "changer") continue;
        changerFrames++;
        if (Math.hypot(state.velocity.x, state.velocity.z) < 0.2) {
          stall++;
          longestStall = Math.max(longestStall, stall);
        } else {
          stall = 0;
        }
      }
      let progressStalled = false;
      for (let start = 0; start + 120 < distanceSamples.length; start++) {
        const delta = distanceSamples[start + 120]! - distanceSamples[start]!;
        if (delta < 0.3) progressStalled = true;
      }
      expect(changerFrames, `lane ${lane} reaches the changer`).toBeGreaterThan(0);
      expect(longestStall, `lane ${lane} does not stall in the changer`).toBeLessThan(60);
      expect(progressStalled, `lane ${lane} keeps making progress in every 2s window`).toBe(false);
      expect(vehicle.getState().distance, `lane ${lane} keeps circulating`).toBeGreaterThan(50);
    }
  }, 120000);
});
