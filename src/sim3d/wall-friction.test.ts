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

describe("wall friction", () => {
  it("applies one exponential tangential decay per second of contact", () => {
    const world = new CollisionWorld(wallScene);
    const position = { x: 0.01005, y: 0.5, z: 0 };
    const velocity = { x: -1, y: 0, z: 1 };
    const wallFriction = 0.5;
    const dt = 1 / 240;
    for (let step = 0; step < 240; step++) {
      position.x = 0.01005;
      velocity.x = -1;
      world.resolveWalls(position, velocity, 0.05, wallFriction, 0, dt, Infinity);
    }
    expect(Math.abs(velocity.x)).toBeLessThan(0.02);
    expect(velocity.z).toBeCloseTo(Math.exp(-wallFriction), 2);
  });
});
