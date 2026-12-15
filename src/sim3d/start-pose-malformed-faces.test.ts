import { describe, expect, it } from "vitest";
import type { KLVisualScene } from "../jiangmen/types";
import { startPoseForLane, startPoseFromScene, VehicleSimulation } from "./vehicle";

function brokenContainer(): unknown {
  return new Proxy({}, {
    get(_target, property) {
      if (property === "length") return 1;
      throw new TypeError(`unexpected access: ${String(property)}`);
    },
  });
}

function makeScene(faces: unknown): KLVisualScene {
  return {
    faces,
    lines: [], ground: [], supports: [], labels: [], difficultyLabels: [], roadPrints: [],
    bounds: { minX: 0, maxX: 1, minY: 0, maxY: 1 },
    extents: {}, moduleCount: 1, crossings: [], cliffCuts: [],
  } as KLVisualScene;
}

describe("start pose malformed faces container", () => {
  it("treats non-array faces as empty without touching index properties", () => {
    for (const bad of [brokenContainer(), null, undefined, 42, "faces", { length: 3 }]) {
      const scene = makeScene(bad);
      expect(() => startPoseForLane(scene, 2)).not.toThrow();
      expect(startPoseForLane(scene, 2)).toBeNull();
      expect(startPoseFromScene(scene)).toBeNull();
      expect(() => new VehicleSimulation(scene)).not.toThrow();
    }
  });
});
