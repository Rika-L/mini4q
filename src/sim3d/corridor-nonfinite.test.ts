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

describe("build non-finite road geometry", () => {
  it("skips road faces with non-finite vertices so waypoints stay finite", () => {
    const face = (x0: number, x1: number) => ({
      type: "road", drivable: true, laneIndex: 0, moduleId: "m", color: "#fff",
      points: [
        { x: x0, y: -20, z: 0 }, { x: x1, y: -20, z: 0 },
        { x: x1, y: 20, z: 0 }, { x: x0, y: 20, z: 0 },
      ],
    });
    const badFace = face(Number.NaN, 20);
    const goodFace = face(0, 20);
    const scene = {
      faces: [badFace, goodFace], lines: [], ground: [], supports: [], labels: [],
      difficultyLabels: [], roadPrints: [], bounds: { minX: 0, maxX: 20, minY: -20, maxY: 20 },
      extents: {}, moduleCount: 1, crossings: [], cliffCuts: [],
    } as never;
    const guide = CorridorGuide.build(scene);
    expect(guide.waypoints.length).toBeGreaterThan(0);
    for (const waypoint of guide.waypoints) {
      expect(Number.isFinite(waypoint.x)).toBe(true);
      expect(Number.isFinite(waypoint.y)).toBe(true);
      expect(Number.isFinite(waypoint.z)).toBe(true);
    }
    guide.targetAhead({ x: 0, y: 0, z: 0 }, 1.1, { x: 1, y: 0, z: 0 }, 0);
    expect(Number.isFinite(guide.targetY)).toBe(true);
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

describe("走廊引导畸形场景数据", () => {
  it("跳过空顶点与非数组面点容器，仍生成有限路点", () => {
    const validPoints = [
      { x: 0, y: -20, z: 0 },
      { x: 100, y: -20, z: 0 },
      { x: 100, y: 20, z: 0 },
      { x: 0, y: 20, z: 0 },
    ];
    const face = (moduleId: string, points: unknown) => ({
      type: "road", drivable: true, laneIndex: 0, moduleId, color: "#fff", points,
    });
    const scene = {
      faces: [
        face("null-point", [null, ...validPoints.slice(1)]),
        face("object-points", { length: 4, 0: validPoints[0], 1: validPoints[1], 2: validPoints[2], 3: validPoints[3] }),
        face("valid", validPoints),
      ],
      lines: [], ground: [], supports: [], labels: [], difficultyLabels: [], roadPrints: [],
      bounds: { minX: 0, maxX: 100, minY: -20, maxY: 20 },
      extents: {}, moduleCount: 1, crossings: [], cliffCuts: [],
    } as unknown as never;

    expect(() => CorridorGuide.build(scene)).not.toThrow();
    expect(() => CorridorGuide.buildFromStartFace(scene, "valid", 0)).not.toThrow();
    for (const guide of [CorridorGuide.build(scene), CorridorGuide.buildFromStartFace(scene, "valid", 0)]) {
      expect(guide.waypoints.length).toBeGreaterThan(0);
      for (const point of guide.waypoints) {
        for (const value of [point.x, point.y, point.z]) expect(Number.isFinite(value)).toBe(true);
      }
    }
  });
});
