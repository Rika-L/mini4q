import { describe, expect, it } from "vitest";
import { CorridorGuide } from "./corridor";

function guideWith(waypoints: Array<{ x: number; y: number; z: number }>): CorridorGuide {
  const guide = CorridorGuide.build({ faces: [] } as never);
  guide.waypoints.length = 0;
  for (const point of waypoints) guide.waypoints.push(point);
  return guide;
}

describe("S1251 corridor extreme waypoint targets", () => {
  it("clamps interpolated targets to finite coordinates", () => {
    const huge = Number.MAX_VALUE;
    const guide = guideWith([{ x: -huge, y: 0, z: 0 }, { x: huge, y: 0, z: 0 }]);
    const target = guide.targetAhead({ x: 0, y: 0, z: 0 }, 1.1);
    expect(target).not.toBeNull();
    for (const value of [target!.x, target!.y, target!.z]) expect(Number.isFinite(value)).toBe(true);
  });

  it("clamps extrapolated targets to finite coordinates", () => {
    const huge = Number.MAX_VALUE;
    const guide = guideWith([{ x: 0, y: 0, z: 0 }, { x: huge, y: 0, z: 0 }]);
    const target = guide.targetAhead({ x: 0, y: 0, z: 0 }, 1e6, { x: 1, y: 0, z: 0 });
    expect(target).not.toBeNull();
    for (const value of [target!.x, target!.y, target!.z]) expect(Number.isFinite(value)).toBe(true);
  });

  it("keeps ordinary targets unchanged", () => {
    const guide = guideWith([{ x: 0, y: 0, z: 0 }, { x: 2, y: 0.5, z: 0 }, { x: 4, y: 1, z: 0 }]);
    const target = guide.targetAhead({ x: 0, y: 0, z: 0 }, 1);
    expect(target).not.toBeNull();
    expect(target!.x).toBeCloseTo(1, 6);
    expect(target!.y).toBeCloseTo(0.25, 6);
  });
});
