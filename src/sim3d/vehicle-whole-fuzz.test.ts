import { describe, expect, it } from "vitest";
import { analyzeTrack } from "@/core/geom";
import { trackSchema } from "@/core/model/schema";
import { buildVisualScene } from "@/jiangmen/adapter";
import { CorridorGuide } from "./corridor";
import { startPoseForLane, VehicleSimulation } from "./vehicle";
import { PHYSICS_PARAM_UI_RANGES, type PhysicsParams } from "./freebody-types";
import track111 from "./fixtures/track-111.json";

const track = trackSchema.parse(track111);
const scene = buildVisualScene(analyzeTrack(track).layout, "height");
const startUid = track.pieces.find((piece) => piece.defId.startsWith("start"))?.uid;

function seeded(seed: number): () => number {
  let value = seed >>> 0;
  return () => {
    value = (value * 1664525 + 1013904223) >>> 0;
    return value / 4294967296;
  };
}

function shortestDelta(from: number, to: number): number {
  let delta = (to - from) % (Math.PI * 2);
  if (delta > Math.PI) delta -= Math.PI * 2;
  if (delta < -Math.PI) delta += Math.PI * 2;
  return delta;
}

const MAX_FRAME_YAW_STEP = 0.5;
const tunables = Object.keys(PHYSICS_PARAM_UI_RANGES) as (keyof PhysicsParams)[];

describe("whole-vehicle UI-reachable tuning invariant (opt-in)", () => {
  it.runIf(process.env.SIM_LONG_TESTS === "1")(
    "stays finite at every reachable tuning boundary",
    () => {
      const keys = tunables;
      // Sweep each slider to both reachable extremes, then a combined all-min
      // and all-max case. These are exactly the values reachable by dragging
      // the UI sliders, which the seeded interior fuzz rarely lands on.
      const patches: Partial<PhysicsParams>[] = [];
      for (const key of keys) {
        const [min, max] = PHYSICS_PARAM_UI_RANGES[key]!;
        patches.push({ [key]: min });
        patches.push({ [key]: max });
      }
      patches.push(Object.fromEntries(keys.map((key) => [key, PHYSICS_PARAM_UI_RANGES[key]![0]])));
      patches.push(Object.fromEntries(keys.map((key) => [key, PHYSICS_PARAM_UI_RANGES[key]![1]])));

      for (let caseIndex = 0; caseIndex < patches.length; caseIndex++) {
        const patch = patches[caseIndex]!;
        const lane = caseIndex % 5;
        const pose = startPoseForLane(scene, lane, { startUid })!;
        const guide = CorridorGuide.buildFromStartFace(scene, startUid, lane);
        const vehicle = new VehicleSimulation(scene, patch, guide);
        vehicle.reset(pose.position, pose.yaw);
        vehicle.setPlaying(true);
        for (let step = 0; step < 6 * 60; step++) {
          vehicle.update(1 / 60);
          const state = vehicle.getState();
          for (const [field, value] of Object.entries({
            ...state.position, ...state.velocity, speed: state.speed,
            yaw: state.yaw, yawRate: state.yawRate, roll: state.roll, pitch: state.pitch,
          })) {
            expect(Number.isFinite(value), `boundary ${caseIndex} ${field} finite`).toBe(true);
          }
        }
      }
    },
    300000,
  );

  it.runIf(process.env.SIM_LONG_TESTS === "1")(
    "keeps yaw finite and free of steering spikes across seeded tunings",
    () => {
      const random = seeded(20261213);
      for (let caseIndex = 0; caseIndex < 24; caseIndex++) {
        const patch: Partial<PhysicsParams> = {};
        for (const key of tunables) {
          const range = PHYSICS_PARAM_UI_RANGES[key]!;
          patch[key] = range[0] + random() * (range[1] - range[0]);
        }
        const lane = caseIndex % 5;
        const pose = startPoseForLane(scene, lane, { startUid })!;
        const guide = CorridorGuide.buildFromStartFace(scene, startUid, lane);
        const vehicle = new VehicleSimulation(scene, patch, guide);
        vehicle.reset(pose.position, pose.yaw);
        vehicle.setPlaying(true);
        const brakingPhase = random() < 0.5;
        let previous = vehicle.getState();
        for (let step = 0; step < 8 * 60; step++) {
          if (brakingPhase && step > 180 && step < 220) vehicle.setBraking(true);
          else if (step === 220) vehicle.setBraking(false);
          vehicle.update(1 / 60);
          const state = vehicle.getState();
          for (const [field, value] of Object.entries({
            ...state.position, ...state.velocity, speed: state.speed,
            yaw: state.yaw, yawRate: state.yawRate, roll: state.roll, pitch: state.pitch,
          })) {
            expect(Number.isFinite(value), `case ${caseIndex} ${field} finite`).toBe(true);
          }
          const yawStep = shortestDelta(previous.yaw, state.yaw);
          const positionJump = Math.hypot(
            state.position.x - previous.position.x,
            state.position.y - previous.position.y,
            state.position.z - previous.position.z,
          );
          // Falling off the track legitimately respawns at the spawn pose with
          // zero horizontal velocity; only a non-respawn yaw whip is a defect.
          const respawned = positionJump > 0.5 && state.velocity.x === 0 && state.velocity.z === 0;
          expect(
            Math.abs(yawStep) <= MAX_FRAME_YAW_STEP || respawned,
            `case ${caseIndex} lane ${lane} step ${step} yaw step ${yawStep.toFixed(2)}`,
          ).toBe(true);
          previous = state;
        }
      }
    },
    300000,
  );
});
