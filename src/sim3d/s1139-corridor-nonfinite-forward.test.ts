import { describe, expect, it } from "vitest";
import type { KLVisualScene } from "../jiangmen/types";
import { CollisionWorld } from "./collision";

function corridorScene(): KLVisualScene {
  return {
    faces: [
      {
        type: "road",
        moduleId: "road",
        color: "#fff",
        points: [
          { x: -100, y: -100, z: 0 },
          { x: 100, y: -100, z: 0 },
          { x: 100, y: 100, z: 0 },
          { x: -100, y: 100, z: 0 },
        ],
      },
      {
        type: "wall",
        moduleId: "wall",
        color: "#fff",
        points: [
          { x: 1, y: -100, z: 0 },
          { x: 1, y: 100, z: 0 },
          { x: 1, y: 100, z: 100 },
          { x: 1, y: -100, z: 100 },
        ],
      },
    ],
    lines: [], ground: [], supports: [], labels: [], difficultyLabels: [], roadPrints: [],
    bounds: { minX: -200, maxX: 200, minY: -100, maxY: 200 },
    extents: {}, moduleCount: 1, crossings: [], cliffCuts: [],
  } as KLVisualScene;
}

describe("S1139 corridorNormal non-finite forward", () => {
  const world = new CollisionWorld(corridorScene());
  const position = { x: 0.955, y: 0.5, z: 0 };

  it.each([Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY])(
    "still probes walls for forward.x=%s",
    (badForwardX) => {
      const normal = world.corridorNormal(
        position,
        { x: badForwardX, y: 0, z: 1 },
        0.055,
        0.4,
      );
      expect(normal).not.toBeNull();
      for (const component of [normal!.x, normal!.y, normal!.z]) {
        expect(Number.isFinite(component), `component ${component}`).toBe(true);
      }
    },
  );
});
