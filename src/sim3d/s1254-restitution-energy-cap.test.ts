import { describe, expect, it } from "vitest";
import { CollisionWorld } from "./collision";

const wallScene = {
  faces: [{
    type: "wall", moduleId: "wall", laneIndex: null,
    points: [
      { x: 0, y: -100, z: -1000 }, { x: 0, y: 100, z: -1000 },
      { x: 0, y: 100, z: 1000 }, { x: 0, y: -100, z: 1000 },
    ],
  }],
} as never;

describe("S1254 restitution energy cap", () => {
  it("does not amplify normal speed when restitution exceeds 1", () => {
    const world = new CollisionWorld(wallScene);
    const position = { x: 0.01005, y: 0.5, z: 0 };
    const velocity = { x: -1, y: 0, z: 0 };
    world.resolveWalls(position, velocity, 0.05, 0, 5, 1 / 240, Infinity);
    expect(Math.abs(velocity.x)).toBeLessThanOrEqual(1 + 1e-9);
  });

  it("keeps a fully elastic bounce at restitution 1", () => {
    const world = new CollisionWorld(wallScene);
    const position = { x: 0.01005, y: 0.5, z: 0 };
    const velocity = { x: -1, y: 0, z: 0 };
    world.resolveWalls(position, velocity, 0.05, 0, 1, 1 / 240, Infinity);
    expect(velocity.x).toBeCloseTo(1, 5);
  });

  it("still dissipates at the default restitution", () => {
    const world = new CollisionWorld(wallScene);
    const position = { x: 0.01005, y: 0.5, z: 0 };
    const velocity = { x: -1, y: 0, z: 0 };
    world.resolveWalls(position, velocity, 0.05, 0, 0.02, 1 / 240, Infinity);
    expect(velocity.x).toBeCloseTo(0.02, 5);
  });
});

