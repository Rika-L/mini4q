import { describe, expect, it } from "vitest";
import { analyzeTrack } from "@/core/geom";
import { trackSchema } from "@/core/model/schema";
import { buildVisualScene } from "@/jiangmen/adapter";
import { CorridorGuide } from "./corridor";
import track111 from "./fixtures/track-111.json";
import { startPoseForLane, VehicleSimulation } from "./vehicle";

const track = trackSchema.parse(track111);
const scene = buildVisualScene(analyzeTrack(track).layout, "height");
const startUid = track.pieces.find((piece) => piece.defId.startsWith("start"))?.uid;
const changerUid = "mxfjivju-q9i9oqq0";

describe("111 wall-contact regression", () => {
  it("keeps every lane on the road through the changer", () => {
    for (let lane = 0; lane < 5; lane++) {
      const guide = CorridorGuide.buildFromStartFace(scene, startUid, lane);
      const pose = startPoseForLane(scene, lane, { startUid })!;
      const vehicle = new VehicleSimulation(scene, {}, guide);
      vehicle.reset(pose.position, pose.yaw);
      vehicle.setPlaying(true);
      let airborne = 0;
      let changerFrames = 0;
      for (let step = 0; step < 16 * 60; step++) {
        vehicle.update(1 / 60);
        const state = vehicle.getState();
        if (!state.grounded) airborne++;
        if (state.uid === changerUid) changerFrames++;
      }
      expect(changerFrames, `lane ${lane} reached the changer`).toBeGreaterThan(0);
      expect(airborne, `lane ${lane} stayed on the road`).toBeLessThan(30);
    }
  });
});
