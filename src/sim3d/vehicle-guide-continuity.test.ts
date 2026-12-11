import { describe, expect, it } from "vitest";
import { analyzeTrack } from "../core/geom";
import { trackSchema } from "../core/model/schema";
import { buildVisualScene } from "../jiangmen/adapter";
import { CorridorGuide } from "./corridor";
import { startPoseForLane, VehicleSimulation } from "./vehicle";

const track = trackSchema.parse({
  version: 1,
  id: "guide-continuity-repro",
  name: "guide continuity repro",
  rails: 5,
  createdAt: "2026-12-11T00:00:00.000Z",
  updatedAt: "2026-12-11T00:00:00.000Z",
  pieces: [
    { uid: "start", defId: "start-120", turn: 0, flip: false, free: { x: 0, y: 0, heading: 0 }, autoTurn: false },
    { uid: "lead", defId: "corner-45", turn: 0, flip: false, autoTurn: false },
    { uid: "changer", defId: "lightning-dragon-changer", turn: 0, flip: false, autoTurn: false },
    { uid: "tail", defId: "straight-full", turn: 0, flip: false, autoTurn: false },
    { uid: "tail2", defId: "straight-full", turn: 0, flip: false, autoTurn: false },
    { uid: "tail3", defId: "straight-full", turn: 0, flip: false, autoTurn: false },
  ],
});

const scene = buildVisualScene(analyzeTrack(track).layout, "height");

describe("guide steering continuity", () => {
  it("engages guide steering below the full-speed threshold", () => {
    const lane = 4;
    const pose = startPoseForLane(scene, lane, { startUid: "start" })!;
    const guide = CorridorGuide.buildFromStartFace(scene, "start", lane);
    // A weak engine keeps the car under the 1.2 m/s full-steer threshold while
    // it approaches the corner, so steering must still engage at low speed.
    const vehicle = new VehicleSimulation(scene, { engineForce: 0.12, stallForce: 1, maxSpeed: 0.8 }, guide);
    vehicle.reset(pose.position, pose.yaw);
    vehicle.setPlaying(true);
    let sawLowSpeedSteering = false;
    for (let step = 0; step < 8 * 60; step++) {
      vehicle.update(1 / 60);
      const state = vehicle.getState();
      const forwardSpeed = state.velocity.x * Math.sin(state.yaw) + state.velocity.z * Math.cos(state.yaw);
      if (forwardSpeed > 0.3 && forwardSpeed < 1.2 && Math.abs(state.guideYawDelta) > 1e-4) {
        sawLowSpeedSteering = true;
      }
    }
    expect(sawLowSpeedSteering, "guide steering engages below 1.2 m/s").toBe(true);
  }, 30000);
});
