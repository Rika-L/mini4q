import { describe, expect, it } from "vitest";
import type { KLVisualScene } from "@/jiangmen/types";
import { CollisionWorld } from "./collision";

function wallScene(): KLVisualScene {
  return {
    faces: [{
      type: "wall",
      moduleId: "thin-wall",
      color: "#fff",
      points: [
        { x: 1, y: -100, z: 0 },
        { x: 1, y: 100, z: 0 },
        { x: 1, y: 100, z: 100 },
        { x: 1, y: -100, z: 100 },
      ],
    }],
    lines: [], ground: [], supports: [], labels: [], difficultyLabels: [], roadPrints: [],
    bounds: { minX: 0, maxX: 1, minY: 0, maxY: 1 },
    extents: {}, moduleCount: 1, crossings: [], cliffCuts: [],
  } as KLVisualScene;
}

describe("S1213 corridorNormal malformed inputs", () => {
  const world = new CollisionWorld(wallScene());

  it("returns null instead of a NaN normal for a non-finite position", () => {
    for (const bad of [Number.NaN, Number.POSITIVE_INFINITY]) {
      const normal = world.corridorNormal(
        { x: bad, y: 0.5, z: 0 },
        { x: 0, y: 0, z: 1 },
        0.05,
      );
      expect(normal).toBeNull();
    }
  });

  it("returns null instead of a partial normal for a non-finite radius", () => {
    const normal = world.corridorNormal(
      { x: 0, y: 0.5, z: 0 },
      { x: 0, y: 0, z: 1 },
      Number.NaN,
    );
    expect(normal).toBeNull();
  });
});
