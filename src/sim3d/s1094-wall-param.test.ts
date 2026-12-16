import { describe, expect, it } from "vitest";
import { CollisionWorld } from "./collision";

const wallScene = {
  faces: [{
    type: "wall",
    moduleId: "wall",
    laneIndex: null,
    points: [
      { x: 0, y: -100, z: -1000 }, { x: 0, y: 100, z: -1000 },
      { x: 0, y: 100, z: 1000 }, { x: 0, y: -100, z: 1000 },
    ],
  }],
} as never;

describe("S1094 wall solver tuning values", () => {
  it("keeps velocity finite when wallFriction is non-finite", () => {
    const world = new CollisionWorld(wallScene);
    const velocity = { x: -1, y: 0, z: 1 };
    world.resolveWalls({ x: 0.01005, y: 0.5, z: 0 }, velocity, 0.05, Number.NaN, 0, 1 / 240, Infinity);
    for (const value of [velocity.x, velocity.y, velocity.z]) expect(Number.isFinite(value)).toBe(true);
  });

  it("keeps velocity finite when restitution is non-finite", () => {
    const world = new CollisionWorld(wallScene);
    const velocity = { x: -1, y: 0, z: 1 };
    world.resolveWalls({ x: 0.01005, y: 0.5, z: 0 }, velocity, 0.05, 0, Number.POSITIVE_INFINITY, 1 / 240, Infinity);
    for (const value of [velocity.x, velocity.y, velocity.z]) expect(Number.isFinite(value)).toBe(true);
  });
});
