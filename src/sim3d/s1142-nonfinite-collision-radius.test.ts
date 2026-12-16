import { describe, expect, it } from "vitest";
import type { KLVisualScene } from "../jiangmen/types";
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

describe("S1142 resolveWalls non-finite radius", () => {
  const world = new CollisionWorld(wallScene());

  it.each([Number.NaN, Number.POSITIVE_INFINITY])(
    "still contacts a wall for radius=%s",
    (badRadius) => {
      const position = { x: 0.01005, y: 0.5, z: 0 };
      const velocity = { x: -1, y: 0, z: 0 };
      const result = world.resolveWalls(position, velocity, badRadius, 0, 0, 1 / 240, 0.6);
      expect(result.contacts).toBeGreaterThan(0);
      expect(result.normal).not.toBeNull();
      expect(result.normal!.x).toBeGreaterThan(0.9);
    },
  );
});
