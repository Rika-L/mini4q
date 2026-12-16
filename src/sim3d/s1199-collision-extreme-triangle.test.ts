import { describe, expect, it } from "vitest";
import type { KLVisualScene } from "@/jiangmen/types";
import { CollisionWorld } from "./collision";

function triangleScene(value: number): KLVisualScene {
  return {
    faces: [{
      type: "road",
      moduleId: "extreme",
      color: "#ffffff",
      points: [
        { x: -value, y: 0, z: 0 },
        { x: value, y: 0, z: 0 },
        { x: 0, y: 100, z: 0 },
      ],
    }],
    lines: [], ground: [], supports: [], labels: [], difficultyLabels: [], roadPrints: [],
    bounds: { minX: 0, maxX: 1, minY: 0, maxY: 1 },
    extents: {}, moduleCount: 1, crossings: [], cliffCuts: [],
  } as KLVisualScene;
}

describe("S1199 collision world extreme triangles", () => {
  it("does not enumerate unbounded spatial-hash ranges", () => {
    const world = new CollisionWorld(triangleScene(Number.MAX_VALUE / 2));

    expect(world.triangles).toHaveLength(1);
    expect(world.sampleGround(0, 0.5, 10, 20)).toMatchObject({
      uid: "extreme",
      laneIndex: null,
    });
  });
});
