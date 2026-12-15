import { describe, expect, it } from "vitest";
import { analyzeTrack } from "@/core/geom";
import { trackSchema } from "@/core/model/schema";
import { buildVisualScene } from "@/jiangmen/adapter";
import { findMusasabiFlightZones } from "./musasabi-flight";
import { CorridorGuide } from "./corridor";
import { startPoseForLane, VehicleSimulation } from "./vehicle";

const makeTrack = (flip: boolean) => trackSchema.parse({
  version: 1, id: "musasabi-flip-jump", name: "musasabi flip jump", rails: 5,
  createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z",
  pieces: [
    { uid: "start", defId: "start", turn: 0, flip: false },
    { uid: "s0", defId: "straight-full", turn: 0, flip: false },
    { uid: "s1", defId: "straight-full", turn: 0, flip: false },
    { uid: "musa", defId: "musasabi-changer", turn: 0, flip },
    { uid: "s2", defId: "straight-full", turn: 0, flip: false },
    { uid: "s3", defId: "straight-full", turn: 0, flip: false },
  ],
});

describe("飞鼠换道器翻转后腾空飞越", () => {
  it.each([false, true])("flip=%s 应识别飞行区并完成换道", (flip) => {
    const scene = buildVisualScene(analyzeTrack(makeTrack(flip)).layout, "height");
    const zones = findMusasabiFlightZones(scene);
    expect(zones, `flip=${flip} 应识别飞行区`).toHaveLength(1);
    const zone = zones[0]!;

    let best = { airborne: 0, landing: 0, reached: false, peak: 0 };
    for (let lane = 0; lane < 5; lane++) {
      const pose = startPoseForLane(scene, lane, { startUid: "start" })!;
      const guide = CorridorGuide.buildFromStartFace(scene, "start", lane);
      const vehicle = new VehicleSimulation(scene, {}, guide);
      vehicle.reset(pose.position, pose.yaw);
      vehicle.setPlaying(true);
      let airborne = 0, landing = 0, reached = false, peak = 0;
      for (let step = 0; step < 12 * 60; step++) {
        const events = vehicle.update(1 / 60);
        airborne += events.filter((event) => event.type === "airborne").length;
        landing += events.filter((event) => event.type === "landing").length;
        const state = vehicle.getState();
        if (!state.grounded) peak = Math.max(peak, state.position.y);
        if (state.laneIndex === zone.landLane) reached = true;
      }
      if (airborne > best.airborne || landing > best.landing) best = { airborne, landing, reached, peak };
    }
    expect(best.airborne, `flip=${flip} 应产生腾空事件`).toBeGreaterThan(0);
    expect(best.landing, `flip=${flip} 应产生落地事件`).toBeGreaterThan(0);
    expect(best.reached, `flip=${flip} 应进入落地坡车道`).toBe(true);
  });
});
