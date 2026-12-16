import { describe, expect, it } from "vitest";
import type { KLVisualScene } from "../jiangmen/types";
import { CollisionWorld } from "./collision";

function wallScene(): KLVisualScene {
  return {
    faces: [{
      type: "wall",
      moduleId: "wall",
      color: "#fff",
      laneIndex: null,
      points: [
        { x: 0, y: -100, z: -1000 },
        { x: 0, y: 100, z: -1000 },
        { x: 0, y: 100, z: 1000 },
        { x: 0, y: -100, z: 1000 },
      ],
    }],
    lines: [], ground: [], supports: [], labels: [], difficultyLabels: [], roadPrints: [],
    bounds: { minX: -1, maxX: 1, minY: -10, maxY: 10 },
    extents: {}, moduleCount: 1, crossings: [], cliffCuts: [],
  } as unknown as KLVisualScene;
}

describe("S1133 negative query radius", () => {
  it("still detects a wall inside the query point", () => {
    const world = new CollisionWorld(wallScene());
    const position = { x: 0.001, y: 0.5, z: 0 };
    const velocity = { x: 0, y: 0, z: 0 };
    const result = world.resolveWalls(position, velocity, -0.05, 0, 0, 1 / 240, Infinity);
    expect(result.contacts).toBeGreaterThan(0);
  });
});
