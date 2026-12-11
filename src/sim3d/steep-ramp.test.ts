import { describe, expect, it } from "vitest";
import { analyzeTrack } from "../core/geom";
import { trackSchema } from "../core/model/schema";
import { buildVisualScene } from "../jiangmen/adapter";
import { CorridorGuide } from "./corridor";
import { startPoseForLane, VehicleSimulation } from "./vehicle";

function rampTrack(defId: string) {
  return trackSchema.parse({
    version: 1,
    id: `ramp-${defId}`,
    name: `ramp ${defId}`,
    rails: 5,
    createdAt: "2026-12-12T00:00:00.000Z",
    updatedAt: "2026-12-12T00:00:00.000Z",
    pieces: [
      { uid: "start", defId: "start-120", turn: 0, flip: false, free: { x: 0, y: 0, heading: 0 }, autoTurn: false },
      { uid: "ramp", defId, turn: 0, flip: false, autoTurn: false },
      { uid: "tail", defId: "straight-full", turn: 0, flip: false, autoTurn: false },
      { uid: "tail2", defId: "straight-full", turn: 0, flip: false, autoTurn: false },
    ],
  });
}

describe("steep ramp climbing", () => {
  for (const defId of ["ramp-half", "bank-30", "bank-45", "xl-saddle", "mountain"]) {
    it(`climbs ${defId} from a standing start`, () => {
      const track = rampTrack(defId);
      const scene = buildVisualScene(analyzeTrack(track).layout, "height");
      const pose = startPoseForLane(scene, 2, { startUid: "start" })!;
      const guide = CorridorGuide.buildFromStartFace(scene, "start", 2);
      const vehicle = new VehicleSimulation(scene, {}, guide);
      vehicle.reset(pose.position, pose.yaw);
      vehicle.setPlaying(true);
      let maxY = -Infinity;
      let airFrames = 0;
      let reachedTail = false;
      for (let step = 0; step < 15 * 60; step++) {
        vehicle.update(1 / 60);
        const s = vehicle.getState();
        maxY = Math.max(maxY, s.position.y);
        if (s.uid === "tail" || s.uid === "tail2") reachedTail = true;
        if (!s.grounded && s.uid !== "tail") airFrames++;
      }
      const state = vehicle.getState();
      expect(reachedTail, `reaches tail after ${defId}`).toBe(true);
      expect(state.speed, `keeps moving after ${defId}`).toBeGreaterThan(0.5);
      expect(maxY, `climbs ${defId}`).toBeGreaterThan(0);
    }, 60000);
  }
});
