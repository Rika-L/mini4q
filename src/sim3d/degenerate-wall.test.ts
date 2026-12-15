import { describe, expect, it } from "vitest";
import type { KLVisualScene } from "../jiangmen/types";
import { CollisionWorld } from "./collision";

function sceneWithDegenerateWall(): KLVisualScene {
  return {
    faces: [{
      type: "wall",
      moduleId: "degenerate-wall",
      color: "#fff",
      // p0 and p1 coincide, so the first fan triangle has zero area.
      points: [
        { x: 0, y: 0, z: 0 },
        { x: 0, y: 0, z: 0 },
        { x: 100, y: 100, z: 10 },
        { x: 0, y: 100, z: 10 },
      ],
    }],
    lines: [], ground: [], supports: [], labels: [], difficultyLabels: [], roadPrints: [],
    bounds: { minX: 0, maxX: 100, minY: 0, maxY: 100 },
    extents: {}, moduleCount: 1, crossings: [], cliffCuts: [],
  } as KLVisualScene;
}

describe("退化墙面不污染碰撞求解", () => {
  it("零面积三角形不进入碰撞世界", () => {
    const world = new CollisionWorld(sceneWithDegenerateWall());
    for (const triangle of world.triangles) {
      expect(Number.isFinite(triangle.normal.x + triangle.normal.y + triangle.normal.z)).toBe(true);
      expect(Math.hypot(triangle.normal.x, triangle.normal.y, triangle.normal.z)).toBeCloseTo(1, 6);
    }
    // The degenerate triangle (p0,p1,p2) is dropped; (p0,p2,p3) remains valid.
    expect(world.triangles).toHaveLength(1);
  });

  it("墙面求解与车辆位置、速度保持有限", () => {
    const world = new CollisionWorld(sceneWithDegenerateWall());
    for (let x = -0.2; x <= 0.3; x += 0.05) {
      for (let y = -0.1; y <= 0.3; y += 0.05) {
        for (let z = -0.2; z <= 0.3; z += 0.05) {
          const position = { x, y, z };
          const velocity = { x: 0.1, y: 0, z: 0.1 };
          world.resolveWalls(position, velocity, 0.05, 0.008, 0.02, 1 / 240, 0.6);
          for (const value of [position.x, position.y, position.z, velocity.x, velocity.z]) {
            expect(Number.isFinite(value)).toBe(true);
          }
        }
      }
    }
  });
});

describe("畸形墙面数据不中断碰撞世界", () => {
  it("跳过空顶点与非数组点容器，保留有效面", () => {
    const valid = [
      { x: 0, y: 0, z: 0 },
      { x: 100, y: 0, z: 0 },
      { x: 100, y: 100, z: 10 },
      { x: 0, y: 100, z: 10 },
    ];
    const scene = {
      faces: [
        { type: "wall", moduleId: "null-point", color: "#fff", points: [null, ...valid.slice(1)] },
        { type: "wall", moduleId: "object-points", color: "#fff", points: { length: 4, 0: valid[0], 1: valid[1], 2: valid[2], 3: valid[3] } },
        { type: "wall", moduleId: "valid", color: "#fff", points: valid },
      ],
      lines: [], ground: [], supports: [], labels: [], difficultyLabels: [], roadPrints: [],
      bounds: { minX: 0, maxX: 100, minY: 0, maxY: 100 },
      extents: {}, moduleCount: 1, crossings: [], cliffCuts: [],
    } as unknown as KLVisualScene;

    const world = new CollisionWorld(scene);
    expect(world.triangles.length).toBeGreaterThan(0);
    expect(new Set(world.triangles.map((triangle) => triangle.uid))).toEqual(new Set(["valid"]));
  });
});
