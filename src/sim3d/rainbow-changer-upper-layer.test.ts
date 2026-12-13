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

describe("rainbow changer upper layer", () => {
  it.runIf(process.env.SIM_LONG_TESTS === "1")(
    "keeps all lanes grounded through the rainbow changer upper deck",
    () => {
      let airborne = 0;
      for (let lane = 0; lane < 5; lane++) {
        const guide = CorridorGuide.buildFromStartFace(scene, startUid, lane);
        const vehicle = new VehicleSimulation(scene, {}, guide);
        const pose = startPoseForLane(scene, lane, { startUid })!;
        vehicle.reset(pose.position, pose.yaw);
        vehicle.setPlaying(true);
        let changerFrames = 0;
        for (let step = 0; step < 90 * 60; step++) {
          vehicle.update(1 / 60);
          const state = vehicle.getState();
          if (state.uid !== "mxfjivju-q9i9oqq0") continue;
          changerFrames++;
          if (!state.grounded) airborne++;
        }
        expect(changerFrames, `lane ${lane} reaches the changer`).toBeGreaterThan(0);
      }
      expect(airborne, "all lanes stay grounded on the overlapping upper deck").toBe(0);
    },
    240000,
  );
});
