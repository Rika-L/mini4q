import { describe, expect, it } from "vitest";
import { analyzeTrack } from "../core/geom";
import { trackSchema } from "../core/model/schema";
import { buildVisualScene } from "../jiangmen/adapter";
import { CorridorGuide } from "./corridor";
import { startPoseForLane, VehicleSimulation } from "./vehicle";

const track = trackSchema.parse({
  version: 1, id: "weak-motor-changer-wedge", name: "weak motor changer wedge", rails: 5,
  createdAt: "2026-12-11T00:00:00.000Z", updatedAt: "2026-12-11T00:00:00.000Z",
  pieces: [
    { uid: "start", defId: "start-120", turn: 0, flip: false, free: { x: 0, y: 0, heading: 0 }, autoTurn: false },
    { uid: "lead", defId: "straight-full", turn: 0, flip: false, autoTurn: false },
    { uid: "changer", defId: "lightning-dragon-changer", turn: 0, flip: false, autoTurn: false },
    { uid: "tail", defId: "straight-full", turn: 0, flip: false, autoTurn: false },
    { uid: "tail2", defId: "straight-full", turn: 0, flip: false, autoTurn: false },
    { uid: "tail3", defId: "straight-full", turn: 0, flip: false, autoTurn: false },
  ],
});
const scene = buildVisualScene(analyzeTrack(track).layout, "height");

describe("weak motor lightning changer recovery", () => {
  for (const maxSpeed of [1, 2, 3.2]) {
    it(`lane 4 leaves the changer with weak motor and maxSpeed ${maxSpeed}`, () => {
      const pose = startPoseForLane(scene, 4, { startUid: "start" })!;
      const guide = CorridorGuide.buildFromStartFace(scene, "start", 4);
      const vehicle = new VehicleSimulation(scene, {
        engineForce: 0.1, maxSpeed, wallFriction: 0.1, wallAssist: 0,
      }, guide);
      vehicle.reset(pose.position, pose.yaw);
      vehicle.setPlaying(true);
      let changerRun = 0;
      let maxChangerRun = 0;
      let left = false;
      for (let step = 0; step < 45 * 60; step++) {
        vehicle.update(1 / 60);
        const state = vehicle.getState();
        if (state.uid === "changer") {
          changerRun++;
          maxChangerRun = Math.max(maxChangerRun, changerRun);
        } else if (changerRun > 0) {
          left = true;
          break;
        }
      }
      expect(left, `maxSpeed ${maxSpeed} leaves the changer`).toBe(true);
      expect(maxChangerRun, `maxSpeed ${maxSpeed} leaves promptly`).toBeLessThan(1200);
    }, 60000);
  }
});
