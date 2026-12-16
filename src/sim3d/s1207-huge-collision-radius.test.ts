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

describe("S1207 huge finite collision radius", () => {
  it("does not enumerate overflowed spatial-hash ranges", () => {
    const world = new CollisionWorld(wallScene());
    Object.defineProperty(world, "grid", {
      value: {
        get() {
          throw new Error("spatial grid queried with an overflowed range");
        },
      },
    });

    let contacts = 0;
    expect(() => {
      contacts = world.resolveWalls(
        { x: 0.01005, y: 0.5, z: 0 },
        { x: -1, y: 0, z: 0 },
        Number.MAX_VALUE,
        0,
        0,
        1 / 240,
        0.6,
      ).contacts;
    }).not.toThrow();
    expect(contacts).toBeGreaterThan(0);
  });
});
