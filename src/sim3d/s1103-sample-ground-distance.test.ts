import { describe, expect, it } from "vitest";
import type { KLVisualScene } from "../jiangmen/types";
import { CollisionWorld } from "./collision";

function flatRoadScene(): KLVisualScene {
  return {
    faces: [{
      type: "road",
      moduleId: "road",
      color: "#fff",
      points: [
        { x: -100, y: -100, z: 0 },
        { x: 100, y: -100, z: 0 },
        { x: 100, y: 100, z: 0 },
        { x: -100, y: 100, z: 0 },
      ],
    }],
    lines: [], ground: [], supports: [], labels: [], difficultyLabels: [], roadPrints: [],
    bounds: { minX: -200, maxX: 200, minY: -100, maxY: 200 },
    extents: {}, moduleCount: 1, crossings: [], cliffCuts: [],
  } as KLVisualScene;
}

describe("S1103 sampleGround maxDistance", () => {
  const world = new CollisionWorld(flatRoadScene());

  it("uses the default reach when maxDistance is non-finite", () => {
    for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      const ground = world.sampleGround(0, 0, 1, bad);
      expect(ground, `maxDistance ${bad}`).not.toBeNull();
      expect(ground!.y).toBeCloseTo(0, 6);
    }
  });

  it("ignores a negative maxDistance instead of rejecting every road", () => {
    const ground = world.sampleGround(0, 0, 1, -2);
    expect(ground).not.toBeNull();
    expect(ground!.y).toBeCloseTo(0, 6);
  });
});
