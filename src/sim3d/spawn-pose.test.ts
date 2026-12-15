import { describe, expect, it } from "vitest";
import type { KLVisualScene } from "../jiangmen/types";
import { CorridorGuide } from "./corridor";
import { startPoseForLane, VehicleSimulation } from "./vehicle";

function sceneWithRoad(thirdVertexZ: number): KLVisualScene {
  const road = (id: string, x: number, z: number) => ({
    type: "road",
    moduleId: id,
    laneIndex: 2,
    color: "#fff",
    points: [
      { x: x * 100, y: -20, z: 0 },
      { x: (x + 1) * 100, y: -20, z: 0 },
      { x: (x + 1) * 100, y: 20, z },
      { x: x * 100, y: 20, z: 0 },
    ],
  });
  return {
    faces: [road("bad", 0, thirdVertexZ), road("good", 8, 0)],
    lines: [], ground: [], supports: [], labels: [], difficultyLabels: [], roadPrints: [],
    bounds: { minX: 0, maxX: 900, minY: -20, maxY: 20 },
    extents: {}, moduleCount: 1, crossings: [], cliffCuts: [],
  } as KLVisualScene;
}

describe("出生面顶点非法时回退", () => {
  it.each([Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY])("忽略非有限顶点 %s 的出生面", (bad) => {
    const scene = sceneWithRoad(bad);
    const pose = startPoseForLane(scene, 2, { hint: { x: 0, z: 0 } });
    expect(pose).not.toBeNull();
    expect(pose!.position.x).toBeGreaterThan(7);
    for (const value of [...Object.values(pose!.position), pose!.yaw]) expect(Number.isFinite(value)).toBe(true);

    const vehicle = new VehicleSimulation(scene);
    const state = vehicle.getState();
    for (const value of Object.values(state.position)) expect(Number.isFinite(value)).toBe(true);
    expect(Number.isFinite(state.yaw)).toBe(true);
  });
});

describe("空字符串起点 uid", () => {
  it("仍按 moduleId 选择出生面与引导起点", () => {
    const scene = sceneWithRoad(0);
    scene.faces[0]!.moduleId = "";
    scene.faces[1]!.moduleId = "later";

    const pose = startPoseForLane(scene, 2, { startUid: "", hint: { x: 8, z: 0 } });
    expect(pose).not.toBeNull();
    // 提示刻意落在第二个模块；指定空 uid 后必须仍选第一个模块。
    expect(pose!.position.x).toBeLessThan(1);

    const guide = CorridorGuide.buildFromStartFace(scene, "", 2);
    expect(guide.waypoints.length).toBeGreaterThan(0);
    expect(guide.waypoints[0]!.x).toBeLessThan(1);
  });
});

describe("畸形出生面数据", () => {
  it("跳过空面、空顶点与非数组点容器，仍从有效面出生", () => {
    const validPoints = [
      { x: 800, y: -20, z: 0 },
      { x: 900, y: -20, z: 0 },
      { x: 900, y: 20, z: 0 },
      { x: 800, y: 20, z: 0 },
    ];
    const scene = {
      faces: [
        null,
        { type: "road", laneIndex: 2, moduleId: "null-point", color: "#fff", points: [null, ...validPoints.slice(1)] },
        { type: "road", laneIndex: 2, moduleId: "object-points", color: "#fff", points: { length: 4, 0: validPoints[0], 1: validPoints[1], 2: validPoints[2], 3: validPoints[3] } },
        { type: "road", laneIndex: 2, moduleId: "valid", color: "#fff", points: validPoints },
      ],
      lines: [], ground: [], supports: [], labels: [], difficultyLabels: [], roadPrints: [],
      bounds: { minX: 0, maxX: 900, minY: -20, maxY: 20 },
      extents: {}, moduleCount: 1, crossings: [], cliffCuts: [],
    } as unknown as KLVisualScene;

    expect(() => startPoseForLane(scene, 2)).not.toThrow();
    expect(() => new VehicleSimulation(scene)).not.toThrow();
    const pose = startPoseForLane(scene, 2);
    expect(pose).not.toBeNull();
    expect(pose!.position.x).toBeGreaterThan(7);
    for (const value of [...Object.values(pose!.position), pose!.yaw]) expect(Number.isFinite(value)).toBe(true);
  });
});
