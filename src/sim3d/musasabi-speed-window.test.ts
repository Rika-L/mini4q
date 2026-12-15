import { describe, expect, it } from "vitest";
import { analyzeTrack } from "@/core/geom";
import { trackSchema } from "@/core/model/schema";
import { buildVisualScene } from "@/jiangmen/adapter";
import { CorridorGuide } from "./corridor";
import { startPoseForLane, VehicleSimulation } from "./vehicle";

const track = trackSchema.parse({
  version: 1, id: "musasabi-speed-window", name: "musasabi speed window", rails: 5,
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

function run(maxSpeed: number) {
  const pose = startPoseForLane(scene, 3, { startUid: "start" })!;
  const guide = CorridorGuide.buildFromStartFace(scene, "start", 3);
  const vehicle = new VehicleSimulation(scene, { maxSpeed, engineForce: 8 }, guide);
  vehicle.reset(pose.position, pose.yaw);
  vehicle.setPlaying(true);
  let firstLapAir: { x: number; y: number; speed: number; uid: string | null }[] = [];
  let firstLapLand: { x: number; y: number }[] = [];
  let reachedTail = false;
  let returnedToStart = false;
  for (let step = 0; step < 10 * 60; step++) {
    const events = vehicle.update(1 / 60);
    if (returnedToStart) continue;
    for (const event of events) {
      if (event.type === "airborne" && event.position.x > 4.5 && event.position.x < 7) {
        firstLapAir.push({ x: event.position.x, y: event.position.y, speed: event.speed, uid: event.uid });
      }
      if (event.type === "landing" && event.position.x > 4.5 && event.position.x < 7) {
        firstLapLand.push({ x: event.position.x, y: event.position.y });
      }
    }
    const state = vehicle.getState();
    if (state.uid === "s2") reachedTail = true;
    if (state.uid === "start" && step > 60) returnedToStart = true;
  }
  return { firstLapAir, firstLapLand, reachedTail };
}

describe("飞鼠换道器速度窗口行为", () => {
  it("速度窗口内由飞行状态机完成高架起飞与落地", () => {
    for (const speed of [2.5, 3.2, 5.0]) {
      const result = run(speed);
      const launch = result.firstLapAir[0];
      const landing = result.firstLapLand[0];
      expect(launch, `maxSpeed=${speed} 应有窗口内起飞`).toBeDefined();
      expect(launch!.speed, `maxSpeed=${speed} 起飞速度应在 2.0..5.5 窗口内`).toBeLessThanOrEqual(5.5);
      expect(landing, `maxSpeed=${speed} 应产生状态机高架落地事件`).toBeDefined();
      expect(landing!.y, `maxSpeed=${speed} 应落在高架坡面`).toBeGreaterThan(0.14);
      expect(result.reachedTail, `maxSpeed=${speed} 应驶过飞鼠段`).toBe(true);
    }
  });

  it("低速掉入断口、超高速由普通物理越过但无状态机落地", () => {
    const slow = run(1.5);
    expect(slow.firstLapLand, "低速不应产生高架落地").toHaveLength(0);

    const fast = run(10);
    expect(fast.firstLapLand, "超高速不进入状态机，故无状态机落地事件").toHaveLength(0);
    expect(fast.reachedTail, "超高速仍可能靠普通物理越过飞鼠段").toBe(true);
  });
});
