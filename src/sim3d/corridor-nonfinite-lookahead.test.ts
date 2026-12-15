import { describe, expect, it } from "vitest";
import { CorridorGuide } from "./corridor";

function guideWithWaypoints(): CorridorGuide {
  const scene = { faces: [] } as never;
  const guide = CorridorGuide.build(scene);
  guide.waypoints.length = 0;
  guide.waypoints.push(
    { x: 0, y: 0, z: 0 },
    { x: 1, y: 0, z: 0 },
    { x: 2, y: 0, z: 0 },
  );
  return guide;
}

describe("targetAhead non-finite lookahead", () => {
  it.each([Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY])(
    "returns a finite target for lookahead=%s",
    (badLookahead) => {
      const guide = guideWithWaypoints();
      const target = guide.targetAhead({ x: 0, y: 0, z: 0 }, badLookahead);
      expect(target).not.toBeNull();
      for (const value of [target!.x, target!.y, target!.z]) {
        expect(Number.isFinite(value), `target component was ${value}`).toBe(true);
      }
    },
  );
});
