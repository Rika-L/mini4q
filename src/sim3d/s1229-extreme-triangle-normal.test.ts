import { describe, expect, it } from "vitest";
import type { KLVisualScene } from "@/jiangmen/types";
import { CollisionWorld } from "./collision";

function wallScene(coordinates: Array<[number, number, number]>): KLVisualScene {
  return {
    faces: [{
      type: "wall",
      moduleId: "extreme-wall",
      color: "#ffffff",
      points: coordinates.map(([x, y, z]) => ({ x, y, z })),
    }],
    lines: [], ground: [], supports: [], labels: [], difficultyLabels: [], roadPrints: [],
    bounds: { minX: 0, maxX: 1, minY: 0, maxY: 1 },
    extents: {}, moduleCount: 1, crossings: [], cliffCuts: [],
  } as KLVisualScene;
}

describe("S1229 extreme triangle normal", () => {
  it("keeps normals finite for extreme finite coordinates", () => {
    const huge = Number.MAX_VALUE / 4;
    const world = new CollisionWorld(wallScene([
      [huge, -huge, 0],
      [huge, huge, 0],
      [-huge, huge, 0],
    ]));

    expect(world.triangles).toHaveLength(1);
    const normal = world.triangles[0]!.normal;
    expect(Number.isFinite(normal.x)).toBe(true);
    expect(Number.isFinite(normal.y)).toBe(true);
    expect(Number.isFinite(normal.z)).toBe(true);
    expect(Math.hypot(normal.x, normal.y, normal.z)).toBeCloseTo(1, 6);
  });

  it("does not inject NaN normals into wall resolution", () => {
    const huge = 1e200;
    const world = new CollisionWorld(wallScene([
      [huge, -huge, 10],
      [huge, huge, 10],
      [huge, 0, -10],
    ]));

    const result = world.resolveWalls(
      { x: huge * 0.01, y: 0, z: 0 },
      { x: 0, y: 0, z: 0 },
      0.05, 0, 0,
    );
    expect(Number.isFinite(result.impulse)).toBe(true);
    if (result.normal) {
      expect(Number.isFinite(result.normal.x)).toBe(true);
      expect(Number.isFinite(result.normal.z)).toBe(true);
    }
  });

  it("still computes the same normals for ordinary triangles", () => {
    const world = new CollisionWorld(wallScene([
      [0, 0, 0],
      [0, 100, 0],
      [0, 0, 100],
    ]));
    expect(world.triangles).toHaveLength(1);
    const normal = world.triangles[0]!.normal;
    expect(Math.abs(normal.x)).toBeCloseTo(1, 6);
    expect(normal.y).toBeCloseTo(0, 6);
    expect(normal.z).toBeCloseTo(0, 6);
  });
});


