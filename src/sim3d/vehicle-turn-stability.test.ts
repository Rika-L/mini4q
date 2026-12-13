import { describe, expect, it } from "vitest";
import { analyzeTrack } from "@/core/geom";
import { trackSchema } from "@/core/model/schema";
import { buildVisualScene } from "@/jiangmen/adapter";
import { CorridorGuide } from "./corridor";
import { MAX_VISUAL_TILT, startPoseForLane, VehicleSimulation } from "./vehicle";
import { DEFAULT_PHYSICS_PARAMS } from "./freebody-types";
import track111 from "./fixtures/track-111.json";

const track = trackSchema.parse(track111);
const scene = buildVisualScene(analyzeTrack(track).layout, "height");
const startUid = track.pieces.find((piece) => piece.defId.startsWith("start"))?.uid;
const changerUid = track.pieces.find((piece) => piece.defId === "rainbow-changer")?.uid;

/** Regression bounds from the 12s five-lane E2E yaw gate; keep defaults near the validated set. */
describe("111 default tuning guardrails", () => {
  it("keeps visual body tilt within a readable range", () => {
    expect(MAX_VISUAL_TILT * 180 / Math.PI).toBeLessThanOrEqual(10);
  });

  it("keeps wheel grip near the validated low-jitter range", () => {
    expect(DEFAULT_PHYSICS_PARAMS.wheelGrip).toBeGreaterThanOrEqual(8.5);
    expect(DEFAULT_PHYSICS_PARAMS.wheelGrip).toBeLessThanOrEqual(9.5);
  });

  it("keeps wall assist inside its effective range", () => {
    // Values above the 4 rad/s guide cap were silently clamped, making the
    // upper part of the tuning slider a no-op.
    expect(DEFAULT_PHYSICS_PARAMS.wallAssist).toBeLessThanOrEqual(4);
    expect(DEFAULT_PHYSICS_PARAMS.wallAssist).toBeGreaterThan(0);
  });
});

describe("111 turn stability", () => {
  it("caps chassis yaw rate even when steering sources stack", () => {
    for (let lane = 0; lane < 5; lane++) {
      const pose = startPoseForLane(scene, lane, { startUid })!;
      const guide = CorridorGuide.buildFromStartFace(scene, startUid, lane);
      const vehicle = new VehicleSimulation(scene, {}, guide);
      vehicle.reset(pose.position, pose.yaw);
      vehicle.setPlaying(true);
      let maxYawRate = 0;
      for (let step = 0; step < 6 * 60; step++) {
        vehicle.update(1 / 60);
        maxYawRate = Math.max(maxYawRate, Math.abs(vehicle.getState().yawRate));
      }
      expect(maxYawRate, `lane ${lane} max yaw rate`).toBeLessThanOrEqual(3.2 + 1e-6);
      expect(vehicle.getState().distance, `lane ${lane} progress`).toBeGreaterThan(10);
    }
  }, 60000);

  it("keeps wall-tangent corrections smooth on every lane", () => {
    for (let lane = 0; lane < 5; lane++) {
      const pose = startPoseForLane(scene, lane, { startUid })!;
      const guide = CorridorGuide.buildFromStartFace(scene, startUid, lane);
      const vehicle = new VehicleSimulation(scene, {}, guide);
      vehicle.reset(pose.position, pose.yaw);
      vehicle.setPlaying(true);
      let maxWallTangentStep = 0;
      let maxCombinedWallYawStep = 0;
      let maxYawStep = 0;
      let longestLowSpeedRun = 0;
      let lowSpeedRun = 0;
      let changerFrames = 0;
      let previousYaw = pose.yaw;
      for (let step = 0; step < 12 * 60; step++) {
        vehicle.update(1 / 60);
        const state = vehicle.getState();
        maxWallTangentStep = Math.max(maxWallTangentStep, Math.abs(state.wallTangentYawDelta));
        const rawCombined = state.wallVelocityYawDelta + state.wallTangentYawDelta;
        const appliedCombined = Math.max(-3 / 240, Math.min(3 / 240, rawCombined));
        maxCombinedWallYawStep = Math.max(maxCombinedWallYawStep, Math.abs(appliedCombined));
        let yawStep = state.yaw - previousYaw;
        if (yawStep > Math.PI) yawStep -= Math.PI * 2;
        if (yawStep < -Math.PI) yawStep += Math.PI * 2;
        if (Math.abs(yawStep) < Math.PI / 2) maxYawStep = Math.max(maxYawStep, Math.abs(yawStep));
        previousYaw = state.yaw;
        if (state.speed < 1) {
          lowSpeedRun++;
          longestLowSpeedRun = Math.max(longestLowSpeedRun, lowSpeedRun);
        } else {
          lowSpeedRun = 0;
        }
        if (changerUid && state.uid === changerUid) changerFrames++;
      }
      expect(maxWallTangentStep, `lane ${lane} wall tangent step`).toBeLessThanOrEqual(4.5 / 240 + 1e-6);
      expect(maxCombinedWallYawStep, `lane ${lane} combined wall yaw step`).toBeLessThanOrEqual(4.2 / 240 + 1e-6);
      expect(maxYawStep / 4, `lane ${lane} yaw step per substep`).toBeLessThan(0.09);
      expect(longestLowSpeedRun, `lane ${lane} low-speed run`).toBeLessThan(90);
      expect(changerFrames, `lane ${lane} reaches changer`).toBeGreaterThan(0);
      expect(vehicle.getState().distance, `lane ${lane} progress`).toBeGreaterThan(10);
    }
  }, 180000);

  it("keeps visual body tilt bounded and continuous through turns", () => {
    const limit = MAX_VISUAL_TILT + 1e-6;
    const maxStepPerSecond = 2.5;
    for (let lane = 0; lane < 5; lane++) {
      const pose = startPoseForLane(scene, lane, { startUid })!;
      const guide = CorridorGuide.buildFromStartFace(scene, startUid, lane);
      const vehicle = new VehicleSimulation(scene, {}, guide);
      vehicle.reset(pose.position, pose.yaw);
      vehicle.setPlaying(true);
      let previousRoll = 0;
      let previousPitch = 0;
      let maxRollStep = 0;
      let maxPitchStep = 0;
      for (let step = 0; step < 12 * 60; step++) {
        vehicle.update(1 / 60);
        const state = vehicle.getState();
        expect(Math.abs(state.roll), `lane ${lane} roll within clamp`).toBeLessThanOrEqual(limit);
        expect(Math.abs(state.pitch), `lane ${lane} pitch within clamp`).toBeLessThanOrEqual(limit);
        maxRollStep = Math.max(maxRollStep, Math.abs(state.roll - previousRoll) * 60);
        maxPitchStep = Math.max(maxPitchStep, Math.abs(state.pitch - previousPitch) * 60);
        previousRoll = state.roll;
        previousPitch = state.pitch;
      }
      expect(maxRollStep, `lane ${lane} roll remains continuous`).toBeLessThan(maxStepPerSecond);
      expect(maxPitchStep, `lane ${lane} pitch remains continuous`).toBeLessThan(maxStepPerSecond);
      expect(vehicle.getState().distance, `lane ${lane} progress`).toBeGreaterThan(10);
    }
  }, 180000);
});
