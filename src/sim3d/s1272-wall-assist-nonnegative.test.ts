import { describe, expect, it } from "vitest";
import { CorridorGuide } from "./corridor";
import { DEFAULT_PHYSICS_PARAMS } from "./freebody-types";
import { MAX_VISUAL_TILT, startPoseForLane, VehicleSimulation } from "./vehicle";
import track111 from "./fixtures/track-111.json";
import { analyzeTrack } from "@/core/geom";
import { trackSchema } from "@/core/model/schema";
import { buildVisualScene } from "@/jiangmen/adapter";

const track = trackSchema.parse(track111);
const scene = buildVisualScene(analyzeTrack(track).layout, "height");
const startUid = track.pieces.find((p) => p.defId.startsWith("start"))?.uid;

function run(assist: number): { maxYawRate: number; distance: number } {
  const lane = 2;
  const pose = startPoseForLane(scene, lane, { startUid })!;
  const guide = CorridorGuide.buildFromStartFace(scene, startUid, lane);
  const vehicle = new VehicleSimulation(scene, { ...DEFAULT_PHYSICS_PARAMS, wallAssist: assist }, guide);
  vehicle.reset(pose.position, pose.yaw);
  vehicle.setPlaying(true);
  let maxYawRate = 0;
  for (let step = 0; step < 5 * 60; step++) {
    vehicle.update(1 / 60);
    maxYawRate = Math.max(maxYawRate, Math.abs(vehicle.getState().yawRate));
  }
  return { maxYawRate, distance: vehicle.getState().distance };
}

describe("S1272 wall assist nonnegative rate", () => {
  it("negative wallAssist cannot produce a reverse steering rate", () => {
    const negative = run(-8);
    expect(negative.maxYawRate).toBeLessThanOrEqual(3.2 + 1e-6);
    expect(negative.distance).toBeGreaterThan(0);
  });

  it("zero wallAssist disables steering assist but keeps motion finite", () => {
    const zero = run(0);
    expect(Number.isFinite(zero.maxYawRate)).toBe(true);
    expect(Number.isFinite(zero.distance)).toBe(true);
  });

  it("positive wallAssist still steers normally", () => {
    const normal = run(DEFAULT_PHYSICS_PARAMS.wallAssist);
    expect(normal.distance).toBeGreaterThan(10);
    expect(normal.maxYawRate).toBeGreaterThan(0);
  });
});
