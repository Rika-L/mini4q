import { describe, expect, it } from "vitest";
import { analyzeTrack } from "@/core/geom";
import { trackSchema } from "@/core/model/schema";
import { buildVisualScene } from "@/jiangmen/adapter";
import { CorridorGuide } from "./corridor";
import track111 from "./fixtures/track-111.json";
import { simulationDeltaFor } from "./freebody-scene";
import { useFreeBodySimStore } from "@/state/sim-freebody-store";
import { startPoseForLane, VehicleSimulation } from "./vehicle";

const track = trackSchema.parse(track111);
const scene = buildVisualScene(analyzeTrack(track).layout, "height");
const startUid = track.pieces.find((piece) => piece.defId.startsWith("start"))?.uid;

describe("free-body simulation rate", () => {
  it("scales the physics delta with the selected rate", () => {
    expect(simulationDeltaFor(1 / 60, 0.5)).toBeCloseTo(1 / 120, 9);
    expect(simulationDeltaFor(1 / 60, 1)).toBeCloseTo(1 / 60, 9);
    expect(simulationDeltaFor(1 / 60, 2)).toBeCloseTo(1 / 30, 9);
  });

  it("caps a stalled frame before applying the rate", () => {
    expect(simulationDeltaFor(1, 2)).toBeCloseTo(0.1, 9);
  });

  it("ignores negative or non-finite frame deltas and invalid rates", () => {
    expect(simulationDeltaFor(-1, 2)).toBe(0);
    expect(simulationDeltaFor(Number.NaN, 2)).toBe(0);
    expect(simulationDeltaFor(1 / 60, 0)).toBeCloseTo(1 / 60, 9);
    expect(simulationDeltaFor(1 / 60, Number.NaN)).toBeCloseTo(1 / 60, 9);
  });

  it("keeps the simulated delta finite for an extreme finite playback rate", () => {
    expect(simulationDeltaFor(0.05, Number.MAX_VALUE)).toBeCloseTo(0.1, 9);
  });

  it("advances HUD time by simulated seconds without rescaling twice", () => {
    useFreeBodySimStore.getState().reset();
    useFreeBodySimStore.setState({ rate: 2 });
    const delta = simulationDeltaFor(1 / 60, useFreeBodySimStore.getState().rate);
    useFreeBodySimStore.getState().advance(delta);
    expect(useFreeBodySimStore.getState().time).toBeCloseTo(delta, 9);
    useFreeBodySimStore.setState({ rate: 1 });
  });

  it("produces the same simulated path at every playback rate", () => {
    const run = (rate: number): number => {
      const guide = CorridorGuide.buildFromStartFace(scene, startUid, 2);
      const pose = startPoseForLane(scene, 2, { startUid })!;
      const vehicle = new VehicleSimulation(scene, {}, guide);
      vehicle.reset(pose.position, pose.yaw);
      vehicle.setPlaying(true);
      // Each rate receives a different real-time delta but the same number
      // of simulated seconds, so fixed-step physics must end in the same place.
      const frameDelta = simulationDeltaFor(1 / 60, rate);
      const frames = Math.round(24 / frameDelta);
      for (let frame = 0; frame < frames; frame++) vehicle.update(frameDelta);
      return vehicle.getState().distance;
    };
    const normal = run(1);
    expect(run(0.5)).toBeCloseTo(normal, 1);
    expect(run(2)).toBeCloseTo(normal, 1);
  }, 120000);
});
