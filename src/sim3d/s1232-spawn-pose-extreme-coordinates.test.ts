import { describe, expect, it } from "vitest";
import type { KLVisualScene } from "@/jiangmen/types";
import { startPoseForLane, VehicleSimulation } from "./vehicle";

function roadScene(value: number): KLVisualScene {
  const points = [
    { x: -value, y: -value, z: 0 },
    { x: value, y: -value, z: 0 },
    { x: value, y: value, z: 0 },
    { x: -value, y: value, z: 0 },
  ];
  return {
    faces: [{ type: "road", moduleId: "extreme-start", color: "#fff", laneIndex: 2, points }],
    lines: [], ground: [], supports: [], labels: [], difficultyLabels: [], roadPrints: [],
    bounds: { minX: -value, maxX: value, minY: -value, maxY: value },
    extents: {}, moduleCount: 1, crossings: [], cliffCuts: [],
  } as KLVisualScene;
}

describe("S1232 spawn pose extreme coordinates", () => {
  it("keeps spawn position and yaw finite for huge finite vertices", () => {
    const value = Number.MAX_VALUE / 8;
    const pose = startPoseForLane(roadScene(value), 2);
    expect(pose).not.toBeNull();
    expect(Number.isFinite(pose!.position.x)).toBe(true);
    expect(Number.isFinite(pose!.position.y)).toBe(true);
    expect(Number.isFinite(pose!.position.z)).toBe(true);
    expect(Number.isFinite(pose!.yaw)).toBe(true);
  });

  it("does not write an infinite spawn pose into vehicle state", () => {
    const vehicle = new VehicleSimulation(roadScene(Number.MAX_VALUE / 8));
    const state = vehicle.getState();
    for (const component of [state.position.x, state.position.y, state.position.z]) {
      expect(Number.isFinite(component)).toBe(true);
    }
    expect(Number.isFinite(state.yaw)).toBe(true);
  });

  it("keeps the usual spawn pose for ordinary road faces", () => {
    const pose = startPoseForLane(roadScene(100), 2);
    expect(pose).not.toBeNull();
    expect(Math.abs(pose!.position.x)).toBeLessThan(1e-6);
    expect(Math.abs(pose!.position.z)).toBeLessThan(1e-6);
    expect(Number.isFinite(pose!.yaw)).toBe(true);
  });
});
