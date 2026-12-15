import { describe, expect, it } from "vitest";
import { CorridorGuide } from "./corridor";

function guideWithWaypoints(): CorridorGuide {
  const scene = { faces: [], meshes: [], modules: [], connections: [] } as never;
  const guide = CorridorGuide.build(scene);
  guide.waypoints.length = 0;
  guide.waypoints.push(
    { x: 0, y: 0, z: 0 },
    { x: 0.5, y: 0, z: 0 },
    { x: 1, y: 0, z: 0 },
    { x: 1.5, y: 0, z: 0 },
  );
  return guide;
}

describe("targetAhead non-finite heading fallback", () => {
  it("keeps the extrapolated target finite when the heading vector is not", () => {
    const makeGuide = () => {
      const guide = guideWithWaypoints();
      guide.waypoints.length = 0;
      guide.waypoints.push({ x: 0, y: 0, z: 0 }, { x: 1e-7, y: 0, z: 0 });
      return guide;
    };
    const expected = makeGuide().targetAhead({ x: 0, y: 0, z: 0 }, 1.1, undefined, 0);
    for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      const target = makeGuide().targetAhead({ x: 0, y: 0, z: 0 }, 1.1, { x: bad, y: 0, z: 0 }, 0);
      expect(target).not.toBeNull();
      expect(Number.isFinite(target!.x)).toBe(true);
      expect(Number.isFinite(target!.z)).toBe(true);
      expect(target).toEqual(expected);
    }
  });
});

describe("走廊引导非有限位姿", () => {
  it("targetAhead 对非有限坐标返回 null 且不推进游标", () => {
    const guide = guideWithWaypoints();
    guide.targetAhead({ x: 0.8, y: 0, z: 0 }, 0.4);
    const target = guide.targetAhead({ x: Number.NaN, y: 0, z: 0 }, 0.4);
    expect(target).toBeNull();
    expect(guide.targetY).toBe(0);
  });

  it("syncHeight 对非有限坐标保持引导高度不变", () => {
    const guide = guideWithWaypoints();
    guide.waypoints[2] = { x: 1, y: 0.7, z: 0 };
    guide.syncHeight({ x: 1, y: 0.7, z: 0 });
    expect(guide.targetY).toBeCloseTo(0.7, 6);
    guide.syncHeight({ x: Number.POSITIVE_INFINITY, y: 0, z: 0 });
    expect(guide.targetY).toBeCloseTo(0.7, 6);
  });

  it("syncHeight 跳过非有限路点而不是卡在旧高度", () => {
    const guide = guideWithWaypoints();
    guide.waypoints[3] = { x: Number.NaN, y: 9, z: 0 };
    guide.syncHeight({ x: 1.5, y: 0.7, z: 0 });
    expect(Number.isFinite(guide.targetY)).toBe(true);
    expect(guide.targetY).toBeCloseTo(0, 6);
  });
});
