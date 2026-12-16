import { describe, expect, it } from "vitest";
import { CollisionWorld } from "./collision";

const wallScene = {
  faces: [{
    type: "wall",
    moduleId: "wall",
    laneIndex: null,
    points: [
      { x: 0, y: -100, z: -1000 },
      { x: 0, y: 100, z: -1000 },
      { x: 0, y: 100, z: 1000 },
      { x: 0, y: -100, z: 1000 },
    ],
  }],
} as never;

describe("S1130 negative restitution", () => {
  it("never pushes a car into the wall it hits", () => {
    const world = new CollisionWorld(wallScene);
    const position = { x: 0.01005, y: 0.5, z: 0 };
    const velocity = { x: -1, y: 0, z: 0 };
    const result = world.resolveWalls(position, velocity, 0.05, 0, -2, 1 / 240, Infinity);
    expect(result.contacts).toBeGreaterThan(0);
    expect(velocity.x).toBeGreaterThanOrEqual(0);
  });
});
