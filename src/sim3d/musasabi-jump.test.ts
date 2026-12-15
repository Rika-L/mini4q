import { describe, expect, it } from "vitest";
import { analyzeTrack } from "@/core/geom";
import { trackSchema } from "@/core/model/schema";
import { buildVisualScene } from "@/jiangmen/adapter";
import { CorridorGuide } from "./corridor";
import { startPoseForLane, VehicleSimulation } from "./vehicle";

const track = trackSchema.parse({
  version: 1, id: "musasabi-jump", name: "musasabi jump", rails: 5,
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
const scene = buildVisualScene(analyzeTrack(track).layout, "height");

describe("飞鼠换道器腾空飞越", () => {
  it("车爬上起跳坡后腾空，落到落地坡完成换道", () => {
    const pose = startPoseForLane(scene, 3, { startUid: "start" })!;
    const guide = CorridorGuide.buildFromStartFace(scene, "start", 3);
    const vehicle = new VehicleSimulation(scene, {}, guide);
    vehicle.reset(pose.position, pose.yaw);
    vehicle.setPlaying(true);

    let airborne = 0, landing = 0, reachedLandingLane = false;
    let maxY = 0;
    let landingHeight = 0;
    let peakY = 0;
    let airEventTime = -1;
    let landEventTime = -1;
    for (let step = 0; step < 12 * 60; step++) {
      const events = vehicle.update(1 / 60);
      const air = events.filter((event) => event.type === "airborne").length;
      const land = events.filter((event) => event.type === "landing").length;
      for (const event of events) {
        if (event.type === "airborne" && airEventTime < 0) airEventTime = event.t;
        if (event.type === "landing" && landEventTime < 0) landEventTime = event.t;
      }
      airborne += air; landing += land;
      const state = vehicle.getState();
      maxY = Math.max(maxY, state.position.y);
      if (state.laneIndex === 6) reachedLandingLane = true;
      if (!state.grounded) peakY = Math.max(peakY, state.position.y);
      if (land > 0) landingHeight = state.position.y;
    }

    expect(maxY, "车应爬上抬升的坡道").toBeGreaterThan(0.08);
    expect(airborne, "应产生腾空事件").toBeGreaterThan(0);
    expect(landing, "应产生落地事件").toBeGreaterThan(0);
    expect(reachedLandingLane, "应进入落地坡车道完成换道").toBe(true);
    expect(peakY, "腾空弧线应明显高于坡顶").toBeGreaterThan(0.2);
    expect(landingHeight, "落地应发生在高架坡面而不是下层主车道").toBeGreaterThan(0.14);
    expect(landEventTime, "落地事件时间戳应晚于起跳事件").toBeGreaterThan(airEventTime);
    expect(landEventTime - airEventTime, "飞行时长应落在真实滞空窗口内").toBeGreaterThan(0.1);
  });
});
