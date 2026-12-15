import { describe, expect, it } from "vitest";
import { CollisionWorld } from "./collision";

describe("CollisionWorld malformed scene", () => {
  it("builds an empty world without throwing for non-object scenes", () => {
    for (const bad of [null, undefined, 42, "bad", []]) {
      expect(() => new CollisionWorld(bad as never)).not.toThrow();
      const world = new CollisionWorld(bad as never);
      expect(world.triangles).toEqual([]);
      expect(world.sampleGround(0, 0, 1)).toBeNull();
      const velocity = { x: 1, y: 0, z: 0 };
      const result = world.resolveWalls({ x: 0, y: 0.5, z: 0 }, velocity, 0.05, 0, 0);
      expect(result.contacts).toBe(0);
      expect(velocity.x).toBe(1);
    }
  });
});
