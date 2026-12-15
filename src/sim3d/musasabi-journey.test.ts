import { describe, expect, it } from "vitest";
import { analyzeTrack } from "@/core/geom";
import { trackSchema } from "@/core/model/schema";
import { buildVisualScene } from "@/jiangmen/adapter";
import { CorridorGuide } from "./corridor";
import { startPoseForLane, VehicleSimulation } from "./vehicle";

const track = trackSchema.parse({
  version: 1, id: "musasabi-journey", name: "musasabi journey", rails: 5,
  createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z",
  pieces: [
    { uid: "start", defId: "start", turn: 0, flip: false },
    { uid: "s0", defId: "straight-full", turn: 0, flip: false },
    { uid: "s1", defId: "straight-full", turn: 0, flip: false },
    { uid: "musa", defId: "musasabi-changer", turn: 0, flip: false },
    { uid: "s2", defId: "straight-full", turn: 0, flip: false },
    { uid: "s3", defId: "straight-full", turn: 0, flip: false },
    { uid: "s4", defId: "straight-full", turn: 0, flip: false },
  ],
});

describe("飞鼠换道器完整旅程诊断", () => {
  it("飞越后应回到主车道并继续前进，不滞留坡道层", () => {
    const scene = buildVisualSceneFromTrack();
    const pose = startPoseForLane(scene, 3, { startUid: "start" })!;
    const guide = CorridorGuide.buildFromStartFace(scene, "start", 3);
    const vehicle = new VehicleSimulation(scene, {}, guide);
    vehicle.reset(pose.position, pose.yaw);
    vehicle.setPlaying(true);

    let maxX = 0;
    let landedOnRamp = false;
    let mergedToMainLane = false;
    for (let step = 0; step < 20 * 60; step++) {
      vehicle.update(1 / 60);
      const state = vehicle.getState();
      maxX = Math.max(maxX, state.position.x);
      if (state.laneIndex === 6 && state.grounded) landedOnRamp = true;
      if (landedOnRamp && state.laneIndex !== null && state.laneIndex <= 4 && state.position.x > 7.2) mergedToMainLane = true;
    }
    expect(maxX, "车应驶过整个赛道").toBeGreaterThan(9);
    expect(landedOnRamp, "应先落到落地坡 lane6").toBe(true);
    expect(mergedToMainLane, "落地后应回到 5 条主车道之一继续前进").toBe(true);
  });
});

function buildVisualSceneFromTrack() {
  return buildVisualScene(analyzeTrack(track).layout, "height");
}
