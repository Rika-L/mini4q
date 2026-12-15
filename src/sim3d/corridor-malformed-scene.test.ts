import { describe, expect, it } from "vitest";
import { CorridorGuide } from "./corridor";

describe("CorridorGuide malformed scene", () => {
  it("builds an empty guide without throwing for non-object scenes", () => {
    for (const bad of [null, undefined, 42, "bad", []]) {
      expect(() => CorridorGuide.build(bad as never)).not.toThrow();
      expect(() => CorridorGuide.buildFromStartFace(bad as never, "start", 2)).not.toThrow();
      const guide = CorridorGuide.build(bad as never);
      expect(guide.waypoints).toEqual([]);
      expect(guide.targetAhead({ x: 0, y: 0, z: 0 })).toBeNull();
    }
  });
});
