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

describe("sampleGround non-finite inputs", () => {
  const world = new CollisionWorld(flatRoadScene());
  it.each([
    { x: Number.NaN, z: 0, fromY: 1 },
    { x: 0, z: Number.POSITIVE_INFINITY, fromY: 1 },
    { x: 0, z: 0, fromY: Number.NEGATIVE_INFINITY },
    { x: 0, z: 0, fromY: Number.NaN },
  ])("returns null for non-finite query %#", (query) => {
    expect(world.sampleGround(query.x, query.z, query.fromY, 2)).toBeNull();
  });
});
