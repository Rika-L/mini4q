import { describe, expect, it } from "vitest";
import { analyzeTrack } from "@/core/geom";
import { trackSchema } from "@/core/model/schema";
import { buildVisualScene } from "@/jiangmen/adapter";
import { CorridorGuide } from "./corridor";
import { DEFAULT_PHYSICS_PARAMS } from "./freebody-types";
import { startPoseForLane, VehicleSimulation } from "./vehicle";
import track111 from "./fixtures/track-111.json";

const track = trackSchema.parse(track111);
const scene = buildVisualScene(analyzeTrack(track).layout, "height");
const startUid = track.pieces.find((piece) => piece.defId.startsWith("start"))?.uid;
const changerUid = "mxfjivju-q9i9oqq0";

describe("free-body speed and stability", () => {
  it("uses practical default speed limits while keeping wall contact tame", () => {
    expect(DEFAULT_PHYSICS_PARAMS.maxSpeed).toBeGreaterThanOrEqual(3.2);
    expect(DEFAULT_PHYSICS_PARAMS.wallFriction).toBeLessThanOrEqual(0.08);
    expect(DEFAULT_PHYSICS_PARAMS.restitution).toBeLessThanOrEqual(0.02);
  });

  it("reaches the rainbow changer on every lane at the default settings", () => {
    for (let lane = 0; lane < 5; lane++) {
      const pose = startPoseForLane(scene, lane, { startUid })!;
      const guide = CorridorGuide.buildFromStartFace(scene, startUid, lane);
      const vehicle = new VehicleSimulation(scene, {}, guide);
      vehicle.reset(pose.position, pose.yaw);
      vehicle.setPlaying(true);
      let changerFrames = 0;
      let airborneFrames = 0;
      for (let step = 0; step < 16 * 60; step++) {
        vehicle.update(1 / 60);
        const state = vehicle.getState();
        if (state.uid === changerUid) changerFrames++;
        if (!state.grounded) airborneFrames++;
      }
      expect(changerFrames, `lane ${lane} reaches changer`).toBeGreaterThan(0);
      expect(airborneFrames, `lane ${lane} stays grounded`).toBeLessThan(30);
    }
  }, 300000);

  it("keeps corner speed ordered by lateral grip at default wall tuning", () => {
    const cornerSpeedFor = (lateralGripMu: number): number => {
      const pose = startPoseForLane(scene, 2, { startUid })!;
      const guide = CorridorGuide.buildFromStartFace(scene, startUid, 2);
      const vehicle = new VehicleSimulation(scene, { lateralGripMu }, guide);
      vehicle.reset(pose.position, pose.yaw);
      vehicle.setPlaying(true);
      let sum = 0;
      let turns = 0;
      for (let step = 0; step < 12 * 60; step++) {
        vehicle.update(1 / 60);
        const state = vehicle.getState();
        if (Math.abs(state.yawRate) > 0.5 && state.speed > 1) {
          sum += state.speed;
          turns++;
        }
      }
      return turns > 0 ? sum / turns : 0;
    };

    expect(cornerSpeedFor(0.2), "low grip corners slower than default").toBeLessThan(
      cornerSpeedFor(DEFAULT_PHYSICS_PARAMS.lateralGripMu) * 0.9,
    );
  }, 300000);
});
