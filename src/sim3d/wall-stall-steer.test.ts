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

describe("wall recovery steering", () => {
  it("does not fully stall while re-entering the changer from a wall", () => {
    const lane = 4;
    const guide = CorridorGuide.buildFromStartFace(scene, startUid, lane);
    const pose = startPoseForLane(scene, lane, { startUid })!;
    const vehicle = new VehicleSimulation(scene, {}, guide);
    vehicle.reset(pose.position, pose.yaw);
    vehicle.setPlaying(true);

    let longestStop = 0;
    let stopFrames = 0;
    for (let step = 0; step < 7 * 60; step++) {
      vehicle.update(1 / 60);
      const state = vehicle.getState();
      const speed = Math.hypot(state.velocity.x, state.velocity.z);
      if (speed < 0.01) {
        stopFrames++;
        longestStop = Math.max(longestStop, stopFrames);
      } else {
        stopFrames = 0;
      }
    }

    expect(longestStop, "steering keeps the car from stopping dead at a rail").toBeLessThan(30);
  });
});
