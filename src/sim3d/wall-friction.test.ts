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

  it("does not double-damp when a car touches both faces of one wall", () => {
    const scene = {
      faces: [
        {
          type: "wall", moduleId: "left", laneIndex: null,
          points: [
            { x: -0.05, y: -100, z: -1000 }, { x: -0.05, y: 100, z: -1000 },
            { x: -0.05, y: 100, z: 1000 }, { x: -0.05, y: -100, z: 1000 },
          ],
        },
        {
          type: "wall", moduleId: "right", laneIndex: null,
          points: [
            { x: 0.05, y: -100, z: -1000 }, { x: 0.05, y: 100, z: -1000 },
            { x: 0.05, y: 100, z: 1000 }, { x: 0.05, y: -100, z: 1000 },
          ],
        },
      ],
    } as never;
    const world = new CollisionWorld(scene);
    const wallFriction = 0.5;
    const dt = 1 / 240;
    const velocity = { x: 0, y: 0, z: 1 };
    const single = new CollisionWorld(wallScene);
    const singleVelocity = { x: 0, y: 0, z: 1 };
    for (let step = 0; step < 240; step++) {
      world.resolveWalls({ x: 0, y: 0.5, z: 0 }, velocity, 0.04, wallFriction, 0, dt, Infinity);
      single.resolveWalls({ x: 0.01005, y: 0.5, z: 0 }, singleVelocity, 0.05, wallFriction, 0, dt, Infinity);
    }
    expect(velocity.z).toBeCloseTo(singleVelocity.z, 3);
    expect(velocity.z).toBeGreaterThan(Math.exp(-2 * wallFriction) - 0.02);
  });
});
