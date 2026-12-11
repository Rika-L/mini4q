import { describe, expect, it } from "vitest";
import type { KLLayout, KLVisualScene } from "@/jiangmen/types";
import { buildCollisionMesh, SIM_UNIT_SCALE, startPose } from "./colliders";
import { buildGuide, guideYawAhead, nearestSample } from "./guide";

function sceneWithFaces(faces: KLVisualScene["faces"]): KLVisualScene {
  return {
    faces,
    lines: [],
    ground: [],
    supports: [],
    labels: [],
    difficultyLabels: [],
    roadPrints: [],
    bounds: { minX: 0, maxX: 0, minY: 0, maxY: 0 },
    extents: {},
    moduleCount: 0,
    crossings: [],
  } as unknown as KLVisualScene;
}

describe("buildCollisionMesh", () => {
  it("只取路面/墙/底座等碰撞面，跳过标线与落差面", () => {
    const quad = [
      { x: 0, y: 0, z: 0 },
      { x: 10, y: 0, z: 0 },
      { x: 10, y: 10, z: 0 },
      { x: 0, y: 10, z: 0 },
    ];
    const scene = sceneWithFaces([
      { type: "road", moduleId: "a", points: quad, color: "#fff" },
      { type: "rail", moduleId: "a", points: quad, color: "#fff" },
      { type: "drop-face", moduleId: "b", points: quad, color: "#fff" },
    ]);
    const mesh = buildCollisionMesh(scene);
    expect(mesh.faceCount).toBe(2);
    expect(mesh.moduleRanges.has("a")).toBe(true);
    expect(mesh.moduleRanges.has("b")).toBe(false);
  });

  it("按 (x,z,y) × 缩放 映射坐标，与 3D 视图同源", () => {
    const scene = sceneWithFaces([
      {
        type: "road",
        moduleId: "a",
        points: [
          { x: 100, y: 200, z: 50 },
          { x: 120, y: 200, z: 50 },
          { x: 120, y: 220, z: 50 },
        ],
        color: "#fff",
      },
    ]);
    const mesh = buildCollisionMesh(scene);
    expect(mesh.vertices[0]).toBeCloseTo(100 * SIM_UNIT_SCALE);
    expect(mesh.vertices[1]).toBeCloseTo(50 * SIM_UNIT_SCALE);
    expect(mesh.vertices[2]).toBeCloseTo(200 * SIM_UNIT_SCALE);
  });

  it("跳过非法坐标与少于三点的面", () => {
    const scene = sceneWithFaces([
      { type: "road", points: [{ x: 0, y: 0 }, { x: 1, y: 1 }], color: "#fff" },
      { type: "wall", points: [{ x: NaN, y: 0 }, { x: 1, y: 1 }, { x: 2, y: 2 }], color: "#fff" },
    ]);
    expect(buildCollisionMesh(scene).faceCount).toBe(0);
  });
});

describe("startPose", () => {
  it("取中间车道首点并朝向第二点", () => {
    const layout = {
      lanes: [
        { index: 0, points: [], segments: [] },
        { index: 1, points: [], segments: [] },
        { index: 2, points: [{ x: 0, y: 0 }, { x: 0, y: 100 }], segments: [] },
        { index: 3, points: [], segments: [] },
        { index: 4, points: [], segments: [] },
      ],
    } as unknown as KLLayout;
    const pose = startPose(layout)!;
    expect(pose.position[0]).toBeCloseTo(0);
    expect(pose.position[2]).toBeCloseTo(0);
    expect(pose.yaw).toBeCloseTo(0); // 沿 +y（three.js +z）前进
  });

  it("车道线不足时返回 null", () => {
    expect(startPose(null)).toBeNull();
    expect(startPose({ lanes: [] } as unknown as KLLayout)).toBeNull();
  });
});

describe("车道引导", () => {
  const layout = {
    lanes: Array.from({ length: 5 }, (_, index) => ({
      index,
      points: index === 2
        ? [
            { x: 0, y: 0 }, { x: 0, y: 50 }, { x: 0, y: 100 },
            { x: 50, y: 150 }, { x: 100, y: 150 },
          ]
        : [],
      segments: [],
    })),
  } as unknown as KLLayout;

  it("构建弧长与朝向，直道段朝向为 0", () => {
    const guide = buildGuide(layout);
    expect(guide.samples).toHaveLength(5);
    expect(guide.total).toBeGreaterThan(0);
    expect(guide.samples[1]!.yaw).toBeCloseTo(0);
  });

  it("最近点查询返回正确索引", () => {
    const guide = buildGuide(layout);
    expect(nearestSample(guide, 100 * SIM_UNIT_SCALE, 150 * SIM_UNIT_SCALE)).toBe(4);
  });

  it("前方引导朝向在弯道处变化", () => {
    const guide = buildGuide(layout);
    const yaw = guideYawAhead(guide, 2, 0.3);
    expect(Number.isFinite(yaw)).toBe(true);
  });
});
