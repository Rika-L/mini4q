import { describe, expect, it } from "vitest";
import { analyzeTrack } from "@/core/geom";
import { trackSchema } from "@/core/model/schema";
import { buildVisualScene } from "@/jiangmen/adapter";
import { CorridorGuide } from "./corridor";
import { startPoseForLane, VehicleSimulation } from "./vehicle";

const track = trackSchema.parse({
  version: 1, id: "yaw-probe", name: "yaw probe", rails: 5,
  createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z",
  pieces: [
    { uid: "start", defId: "start", turn: 0, flip: false },
    { uid: "s0", defId: "straight-full", turn: 0, flip: false },
    { uid: "s1", defId: "straight-full", turn: 0, flip: false },
    { uid: "musa", defId: "musasabi-changer", turn: 0, flip: false },
    { uid: "s2", defId: "straight-full", turn: 0, flip: false },
    { uid: "s3", defId: "straight-full", turn: 0, flip: false },
  ],
});

describe("飞鼠腾空姿态", () => {
  it("腾空期间车身朝向始终贴合速度方向，不出现侧滑", () => {
    const scene = buildVisualScene(analyzeTrack(track).layout, "height");
    const pose = startPoseForLane(scene, 3, { startUid: "start" })!;
    const guide = CorridorGuide.buildFromStartFace(scene, "start", 3);
    const vehicle = new VehicleSimulation(scene, {}, guide);
    vehicle.reset(pose.position, pose.yaw);
    vehicle.setPlaying(true);
    const samples: { x: number; yawDeg: number; velDeg: number; diff: number }[] = [];
    for (let step = 0; step < 12 * 60; step++) {
      const stateBefore = vehicle.getState();
      vehicle.update(1 / 60);
      const state = vehicle.getState();
      if (!stateBefore.grounded || !state.grounded) {
        if (state.position.x > 5.1 && state.position.x < 6.0) {
          const yawDeg = state.yaw * 180 / Math.PI;
          const velDeg = Math.atan2(state.velocity.x, state.velocity.z) * 180 / Math.PI;
          let diff = ((velDeg - yawDeg + 540) % 360) - 180;
          samples.push({ x: +state.position.x.toFixed(2), yawDeg: +yawDeg.toFixed(1), velDeg: +velDeg.toFixed(1), diff: +diff.toFixed(1) });
        }
      }
    }
    expect(samples.length, "应采集到腾空帧").toBeGreaterThan(5);
    for (const sample of samples) {
      expect(Math.abs(sample.diff), `x=${sample.x} 车身不应侧滑`).toBeLessThan(5);
    }
  });
});
