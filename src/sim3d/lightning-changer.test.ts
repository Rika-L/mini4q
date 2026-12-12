import { describe, expect, it } from "vitest";
import { analyzeTrack } from "../core/geom";
import { trackSchema } from "../core/model/schema";
import { buildVisualScene } from "../jiangmen/adapter";
import { CorridorGuide } from "./corridor";
import type { PhysicsParams } from "./freebody-types";
import { startPoseForLane, VehicleSimulation } from "./vehicle";

const track = trackSchema.parse({
  version: 1,
  id: "lightning-changer-repro",
  name: "闪电飞龙换道器复现",
  rails: 5,
  createdAt: "2026-12-11T00:00:00.000Z",
  updatedAt: "2026-12-11T00:00:00.000Z",
  pieces: [
    { uid: "start", defId: "start-120", turn: 0, flip: false, free: { x: 0, y: 0, heading: 0 }, autoTurn: false },
    { uid: "lead", defId: "straight-full", turn: 0, flip: false, autoTurn: false },
    { uid: "changer", defId: "lightning-dragon-changer", turn: 0, flip: false, autoTurn: false },
    { uid: "tail", defId: "straight-full", turn: 0, flip: false, autoTurn: false },
    { uid: "tail2", defId: "straight-full", turn: 0, flip: false, autoTurn: false },
    { uid: "tail3", defId: "straight-full", turn: 0, flip: false, autoTurn: false },
  ],
});

const scene = buildVisualScene(analyzeTrack(track).layout, "height");

describe("lightning dragon changer", () => {
  it("resumes cleanly after pausing inside the changer", () => {
    for (let lane = 0; lane < 5; lane++) {
      const pose = startPoseForLane(scene, lane, { startUid: "start" })!;
      const guide = CorridorGuide.buildFromStartFace(scene, "start", lane);
      const vehicle = new VehicleSimulation(scene, {}, guide);
      vehicle.reset(pose.position, pose.yaw);
      vehicle.setPlaying(true);
      let paused = false;
      let maxChangerRun = 0;
      let changerRun = 0;
      for (let step = 0; step < 25 * 60; step++) {
        if (!paused && vehicle.getState().uid === "changer") {
          vehicle.setPlaying(false);
          for (let idle = 0; idle < 60; idle++) vehicle.update(1 / 60);
          vehicle.setPlaying(true);
          paused = true;
        }
        vehicle.update(1 / 60);
        const state = vehicle.getState();
        if (state.uid === "changer") {
          changerRun++;
          maxChangerRun = Math.max(maxChangerRun, changerRun);
        } else {
          changerRun = 0;
        }
      }
      expect(paused, `lane ${lane} reaches the changer`).toBe(true);
      expect(maxChangerRun, `lane ${lane} leaves after a pause`).toBeLessThan(300);
    }
  }, 120000);

  it("still leaves the changer when the motor is cut mid-run", () => {
    for (let lane = 0; lane < 5; lane++) {
      const pose = startPoseForLane(scene, lane, { startUid: "start" })!;
      const guide = CorridorGuide.buildFromStartFace(scene, "start", lane);
      const vehicle = new VehicleSimulation(scene, {}, guide);
      vehicle.reset(pose.position, pose.yaw);
      vehicle.setPlaying(true);
      let changed = false;
      let changerRun = 0;
      let maxChangerRun = 0;
      for (let step = 0; step < 20 * 60; step++) {
        if (!changed && vehicle.getState().uid === "changer") {
          vehicle.setParams({ engineForce: 0.1, maxSpeed: 1 });
          changed = true;
        }
        vehicle.update(1 / 60);
        const state = vehicle.getState();
        if (state.uid === "changer") {
          changerRun++;
          maxChangerRun = Math.max(maxChangerRun, changerRun);
        } else {
          changerRun = 0;
        }
      }
      expect(changed, `lane ${lane} reaches the changer`).toBe(true);
      expect(maxChangerRun, `lane ${lane} leaves after a motor cut`).toBeLessThan(300);
    }
  }, 120000);

  it("still crosses the changer with extreme tuning sliders", () => {
    const layouts: Array<{ name: string; params: Partial<PhysicsParams> }> = [
      { name: "slow motor", params: { engineForce: 0.1, maxSpeed: 1 } },
      { name: "fast motor", params: { engineForce: 8, stallForce: 8, maxSpeed: 15 } },
      { name: "low grip", params: { lateralGripMu: 0.2, wheelGrip: 1, frictionCircleStrength: 1 } },
      { name: "high grip", params: { lateralGripMu: 2, wheelGrip: 20, frictionCircleStrength: 0 } },
      { name: "sticky walls", params: { wallFriction: 0.1, wallAssist: 0 } },
      { name: "slippery walls", params: { wallFriction: 0, wallAssist: 4 } },
    ];
    for (const layout of layouts) {
      for (let lane = 0; lane < 5; lane++) {
        const pose = startPoseForLane(scene, lane, { startUid: "start" })!;
        const guide = CorridorGuide.buildFromStartFace(scene, "start", lane);
        const vehicle = new VehicleSimulation(scene, layout.params, guide);
        vehicle.reset(pose.position, pose.yaw);
        vehicle.setPlaying(true);
        let changerRun = 0;
        let maxChangerRun = 0;
        for (let step = 0; step < 30 * 60; step++) {
          vehicle.update(1 / 60);
          const state = vehicle.getState();
          if (state.uid === "changer") {
            changerRun++;
            maxChangerRun = Math.max(maxChangerRun, changerRun);
          } else {
            changerRun = 0;
          }
        }
        expect(maxChangerRun, `${layout.name} lane ${lane} crosses promptly`).toBeLessThan(300);
      }
    }
  }, 120000);

  it("still crosses the changer when braked under extreme tuning sliders", () => {
    const layouts: Array<{ name: string; params: Partial<PhysicsParams> }> = [
      { name: "slow motor", params: { engineForce: 0.1, maxSpeed: 1 } },
      { name: "fast motor", params: { engineForce: 8, stallForce: 8, maxSpeed: 15 } },
      { name: "low grip", params: { lateralGripMu: 0.2, wheelGrip: 1, frictionCircleStrength: 1 } },
      { name: "high grip", params: { lateralGripMu: 2, wheelGrip: 20, frictionCircleStrength: 0 } },
      { name: "sticky walls", params: { wallFriction: 0.1, wallAssist: 0 } },
      { name: "slippery walls", params: { wallFriction: 0, wallAssist: 4 } },
    ];
    for (const layout of layouts) {
      for (let lane = 0; lane < 5; lane++) {
        const pose = startPoseForLane(scene, lane, { startUid: "start" })!;
        const guide = CorridorGuide.buildFromStartFace(scene, "start", lane);
        const vehicle = new VehicleSimulation(scene, layout.params, guide);
        vehicle.reset(pose.position, pose.yaw);
        vehicle.setPlaying(true);
        let brakeFrames = 0;
        let braked = false;
        let changerRun = 0;
        let maxChangerRun = 0;
        let longestStall = 0;
        let stall = 0;
        for (let step = 0; step < 45 * 60; step++) {
          if (!braked && vehicle.getState().uid === "changer" && changerRun > 10) {
            vehicle.setBraking(true);
            brakeFrames = 30;
            braked = true;
          }
          if (brakeFrames > 0 && --brakeFrames === 0) vehicle.setBraking(false);
          vehicle.update(1 / 60);
          const state = vehicle.getState();
          if (state.uid === "changer") {
            changerRun++;
            maxChangerRun = Math.max(maxChangerRun, changerRun);
            if (Math.hypot(state.velocity.x, state.velocity.z) < 0.2) {
              stall++;
              longestStall = Math.max(longestStall, stall);
            } else stall = 0;
          } else changerRun = 0;
        }
        const label = `${layout.name} lane ${lane}`;
        expect(braked, `${label} reaches the changer`).toBe(true);
        expect(longestStall, `${label} does not wedge after braking`).toBeLessThan(300);
        expect(maxChangerRun, `${label} leaves after braking`).toBeLessThan(300);
      }
    }
  }, 180000);

  it("lets every lane enter the changer and keep moving", () => {
    for (let lane = 0; lane < 5; lane++) {
      const pose = startPoseForLane(scene, lane, { startUid: "start" })!;
      const guide = CorridorGuide.buildFromStartFace(scene, "start", lane);
      const vehicle = new VehicleSimulation(scene, {}, guide);
      vehicle.reset(pose.position, pose.yaw);
      vehicle.setPlaying(true);
      let changerFrames = 0;
      let passed = false;
      let longestChangerStall = 0;
      let changerStall = 0;
      let maxChangerRun = 0;
      let changerRun = 0;
      for (let step = 0; step < 20 * 60; step++) {
        vehicle.update(1 / 60);
        const state = vehicle.getState();
        if (state.uid === "changer") {
          changerFrames++;
          changerRun++;
          maxChangerRun = Math.max(maxChangerRun, changerRun);
          // A wheeled mini car should never come to a sustained halt inside
          // the changer. Track the longest run of near-zero forward speed so
          // a car that enters and then wedges against a rail is caught here.
          if (Math.hypot(state.velocity.x, state.velocity.z) < 0.2) {
            changerStall++;
            longestChangerStall = Math.max(longestChangerStall, changerStall);
          } else {
            changerStall = 0;
          }
        }
        if (state.uid === "tail") passed = true;
        if (state.uid !== "changer") changerRun = 0;
      }
      expect(changerFrames, `lane ${lane} enters the changer`).toBeGreaterThan(0);
      expect(passed, `lane ${lane} passes the changer`).toBe(true);
      expect(longestChangerStall, `lane ${lane} does not stall in the changer`).toBeLessThan(60);
      expect(maxChangerRun, `lane ${lane} crosses the changer promptly`).toBeLessThan(120);
    }
  }, 60000);

  it("leaves the changer after the brake is tapped inside it", () => {
    for (let lane = 0; lane < 5; lane++) {
      const pose = startPoseForLane(scene, lane, { startUid: "start" })!;
      const guide = CorridorGuide.buildFromStartFace(scene, "start", lane);
      const vehicle = new VehicleSimulation(scene, {}, guide);
      vehicle.reset(pose.position, pose.yaw);
      vehicle.setPlaying(true);
      let changerFrames = 0;
      let left = false;
      let stall = 0;
      let longestStall = 0;
      let brakeFrames = 0;
      let brakingStarted = false;
      let brakingDone = false;
      for (let step = 0; step < 25 * 60; step++) {
        const before = vehicle.getState();
        if (!brakingStarted && before.uid === "changer" && changerFrames > 10) {
          vehicle.setBraking(true);
          brakeFrames = 30;
          brakingStarted = true;
        }
        if (brakeFrames > 0) {
          brakeFrames--;
          if (brakeFrames === 0) {
            vehicle.setBraking(false);
            brakingDone = true;
          }
        }
        vehicle.update(1 / 60);
        const state = vehicle.getState();
        if (state.uid === "changer") {
          changerFrames++;
          if (Math.hypot(state.velocity.x, state.velocity.z) < 0.2) {
            stall++;
            longestStall = Math.max(longestStall, stall);
          } else {
            stall = 0;
          }
        } else if (changerFrames > 0) {
          left = true;
          break;
        }
      }
      expect(brakingDone, `lane ${lane} actually brakes in the changer`).toBe(true);
      expect(changerFrames, `lane ${lane} reaches the changer`).toBeGreaterThan(0);
      expect(left, `lane ${lane} exits after braking`).toBe(true);
      expect(longestStall, `lane ${lane} never wedges after braking`).toBeLessThan(90);
    }
  }, 60000);

  it("leaves the changer after repeated brake taps", () => {
    for (let lane = 0; lane < 5; lane++) {
      const pose = startPoseForLane(scene, lane, { startUid: "start" })!;
      const guide = CorridorGuide.buildFromStartFace(scene, "start", lane);
      const vehicle = new VehicleSimulation(scene, {}, guide);
      vehicle.reset(pose.position, pose.yaw);
      vehicle.setPlaying(true);
      let taps = 0;
      let tapCooldown = 0;
      let changerFrames = 0;
      let left = false;
      for (let step = 0; step < 30 * 60; step++) {
        const before = vehicle.getState();
        if (before.uid === "changer" && changerFrames > 10 && taps < 3 && tapCooldown === 0) {
          vehicle.setBraking(true);
          tapCooldown = 20;
          taps++;
        } else if (tapCooldown === 1) {
          vehicle.setBraking(false);
        }
        if (tapCooldown > 0) tapCooldown--;
        vehicle.update(1 / 60);
        const state = vehicle.getState();
        if (state.uid === "changer") changerFrames++;
        else if (changerFrames > 0) {
          left = true;
          break;
        }
      }
      expect(taps, `lane ${lane} taps the brake three times`).toBe(3);
      expect(changerFrames, `lane ${lane} reaches the changer`).toBeGreaterThan(0);
      expect(left, `lane ${lane} exits after repeated braking`).toBe(true);
    }
  }, 60000);
});
