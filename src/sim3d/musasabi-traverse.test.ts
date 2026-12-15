import { describe, expect, it } from "vitest";
import { analyzeTrack } from "@/core/geom";
import { trackSchema } from "@/core/model/schema";
import { buildVisualScene } from "@/jiangmen/adapter";
import { CorridorGuide } from "./corridor";
import { startPoseForLane, VehicleSimulation } from "./vehicle";

const pieces = [
  { uid: "start", defId: "start", turn: 0, flip: false },
  { uid: "s0", defId: "straight-full", turn: 0, flip: false },
  { uid: "s1", defId: "straight-full", turn: 0, flip: false },
  { uid: "musa", defId: "musasabi-changer", turn: 0, flip: false },
  { uid: "s2", defId: "straight-full", turn: 0, flip: false },
  { uid: "s3", defId: "straight-full", turn: 0, flip: false },
];
const track = trackSchema.parse({
  version: 1, id: "musasabi-traverse", name: "musasabi traverse", rails: 5,
  createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z", pieces,
});
const scene = buildVisualScene(analyzeTrack(track).layout, "height");

describe("飞鼠换道器赛道可通行性", () => {
  it.each([0, 2, 4])("车道 %i 经过飞鼠段不被坡道侧墙夹停", (lane) => {
    const pose = startPoseForLane(scene, lane, { startUid: "start" })!;
    const guide = CorridorGuide.buildFromStartFace(scene, "start", lane);
    const vehicle = new VehicleSimulation(scene, {}, guide);
    vehicle.reset(pose.position, pose.yaw);
    vehicle.setPlaying(true);

    let entered = false;
    let stalledInMusa = 0;
    for (let step = 0; step < 12 * 60; step++) {
      vehicle.update(1 / 60);
      const state = vehicle.getState();
      if (state.uid !== "musa") continue;
      entered = true;
      if (state.speed < 1) stalledInMusa++;
    }

    expect(entered, `车道 ${lane} 应进入飞鼠段`).toBe(true);
    expect(stalledInMusa, `车道 ${lane} 不应被坡道侧墙夹停`).toBeLessThan(30);
  });
});
