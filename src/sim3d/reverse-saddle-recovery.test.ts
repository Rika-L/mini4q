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
const saddleUid = "mxfjlmh6-bcwvzep8";

describe("reverse saddle wall recovery", () => {
  it.runIf(process.env.SIM_LONG_TESTS === "1")(
    "keeps all lanes rolling through the reverse saddle",
    () => {
      for (let lane = 0; lane < 5; lane++) {
        const guide = CorridorGuide.buildFromStartFace(scene, startUid, lane);
        const vehicle = new VehicleSimulation(scene, {}, guide);
        const pose = startPoseForLane(scene, lane, { startUid })!;
        vehicle.reset(pose.position, pose.yaw);
        vehicle.setPlaying(true);
        let saddleFrames = 0;
        let saddleSlow = 0;
        for (let step = 0; step < 90 * 60; step++) {
          vehicle.update(1 / 60);
          const state = vehicle.getState();
          if (state.uid !== saddleUid) continue;
          saddleFrames++;
          if (Math.hypot(state.velocity.x, state.velocity.z) < 0.15) saddleSlow++;
        }
        expect(saddleFrames, `lane ${lane} reaches the reverse saddle`).toBeGreaterThan(0);
        expect(saddleSlow, `lane ${lane} keeps rolling through the reverse saddle`).toBe(0);
      }
    },
    240000,
  );
});
