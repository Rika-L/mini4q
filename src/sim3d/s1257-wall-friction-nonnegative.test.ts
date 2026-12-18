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

describe("S1257 wall friction never amplifies", () => {
  it("treats negative wall friction as zero instead of accelerating", () => {
    const world = new CollisionWorld(wallScene);
    const position = { x: 0.01005, y: 0.5, z: 0 };
    const velocity = { x: 0, y: 0, z: 1 };
    for (let step = 0; step < 240; step++) {
      position.x = 0.01005;
      velocity.x = 0;
      world.resolveWalls(position, velocity, 0.05, -5, 0, 1 / 240, Infinity);
    }
    expect(velocity.z).toBeCloseTo(1, 5);
  });

  it("treats non-finite wall friction as zero", () => {
    for (const friction of [Number.NaN, Number.POSITIVE_INFINITY]) {
      const world = new CollisionWorld(wallScene);
      const velocity = { x: 0, y: 0, z: 1 };
      world.resolveWalls({ x: 0.01005, y: 0.5, z: 0 }, velocity, 0.05, friction, 0, 1 / 240, Infinity);
      expect(Number.isFinite(velocity.z)).toBe(true);
      expect(velocity.z).toBe(1);
    }
  });

  it("still dampens with positive friction", () => {
    const world = new CollisionWorld(wallScene);
    const velocity = { x: 0, y: 0, z: 1 };
    world.resolveWalls({ x: 0.01005, y: 0.5, z: 0 }, velocity, 0.05, 0.5, 0, 1 / 240, Infinity);
    expect(velocity.z).toBeLessThan(1);
    expect(velocity.z).toBeGreaterThan(0.99);
  });
});
