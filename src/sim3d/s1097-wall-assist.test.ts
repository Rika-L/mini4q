import { describe, expect, it } from "vitest";
import { analyzeTrack } from "../core/geom";
import { trackSchema } from "../core/model/schema";
import { buildVisualScene } from "../jiangmen/adapter";
import { CorridorGuide } from "./corridor";
import { startPoseForLane, VehicleSimulation } from "./vehicle";

const track = trackSchema.parse({
  version: 1, id: "s1097-wall-assist", name: "S1097 wall assist", rails: 5,
  createdAt: "2026-12-16T00:00:00.000Z", updatedAt: "2026-12-16T00:00:00.000Z",
  pieces: [
    { uid: "start", defId: "start-120", turn: 0, flip: false, free: { x: 0, y: 0, heading: 0 }, autoTurn: false },
    { uid: "turn", defId: "corner-90", turn: 0, flip: false, autoTurn: false },
    { uid: "tail", defId: "straight-full", turn: 0, flip: false, autoTurn: false },
  ],
});

function run(value: number) {
  const scene = buildVisualScene(analyzeTrack(track).layout, "height");
  const guide = CorridorGuide.buildFromStartFace(scene, "start", 2);
  const pose = startPoseForLane(scene, 2, { startUid: "start" })!;
  const vehicle = new VehicleSimulation(scene, { wallAssist: value }, guide);
  vehicle.reset(pose.position, pose.yaw);
  vehicle.setPlaying(true);
  for (let step = 0; step < 240; step++) vehicle.update(1 / 60);
  return { state: vehicle.getState(), telemetry: vehicle.getFrameTelemetry() };
}

describe("S1097 wallAssist tuning", () => {
  for (const [label, value] of [["NaN", Number.NaN], ["Infinity", Number.POSITIVE_INFINITY]] as const) {
    it(`keeps yaw finite when wallAssist is ${label}`, () => {
      const result = run(value);
      expect(Number.isFinite(result.state.yaw), `yaw ${result.state.yaw}`).toBe(true);
      expect(Number.isFinite(result.state.yawRate), `yawRate ${result.state.yawRate}`).toBe(true);
      expect(Number.isFinite(result.state.speed), `speed ${result.state.speed}`).toBe(true);
      expect(Number.isFinite(result.telemetry.wallContacts)).toBe(true);
    });
  }
});
