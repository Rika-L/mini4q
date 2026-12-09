import { describe, expect, it } from "vitest";
import type { KLVisualScene } from "./index";
import { mirrorVisualY } from "./mirror-visual";

function sampleScene(): KLVisualScene {
  return {
    faces: [{ type: "road", points: [{ x: 10, y: 20, z: 3 }], color: "#fff" }],
    lines: [{ points: [{ x: 1, y: 2 }] }],
    ground: [[{ x: -5, y: -7 }]],
    supports: [{ from: { x: 0, y: 4 }, to: { x: 0, y: -4 } }],
    labels: [{ x: 3, y: 9 }],
    difficultyLabels: [{ text: "弯", point: { x: 6, y: -8 } }],
    roadPrints: [{ points: [{ x: 2, y: 5 }] }],
    bounds: { minX: -10, maxX: 30, minY: -40, maxY: 50 },
    extents: { minX: 0, maxX: 108, minY: -20, maxY: 72, minZ: 0, maxZ: 10 },
    moduleCount: 1,
    previewYaw: 0.5,
    crossings: [{ points: [{ x: 7, y: 11 }] }],
    cliffCuts: [{ from: { x: 1, y: 3 }, to: { x: 2, y: 4 } }],
  } as unknown as KLVisualScene;
}

describe("mirrorVisualY", () => {
  it("镜像所有几何点的 y，并按区间翻转 bounds / extents", () => {
    const scene = sampleScene();
    const mirrored = mirrorVisualY(scene);

    expect(mirrored.faces[0]!.points[0]).toEqual({ x: 10, y: -20, z: 3 });
    expect(mirrored.lines[0]!.points[0]).toEqual({ x: 1, y: -2 });
    expect(mirrored.ground[0]![0]).toEqual({ x: -5, y: 7 });
    expect(mirrored.supports[0]).toEqual({ from: { x: 0, y: -4 }, to: { x: 0, y: 4 } });
    expect(mirrored.difficultyLabels[0]!.point).toEqual({ x: 6, y: 8 });
    expect(mirrored.bounds).toEqual({ minX: -10, maxX: 30, minY: -50, maxY: 40 });
    expect((mirrored.extents as { minY: number; maxY: number }).minY).toBe(-72);
    expect((mirrored.extents as { minY: number; maxY: number }).maxY).toBe(20);
  });

  it("不改动原始场景，并保留角度等非坐标字段", () => {
    const scene = sampleScene();
    const mirrored = mirrorVisualY(scene);

    expect(scene.faces[0]!.points[0]!.y).toBe(20);
    expect(scene.bounds).toEqual({ minX: -10, maxX: 30, minY: -40, maxY: 50 });
    expect(mirrored.previewYaw).toBe(0.5);
    expect(mirrored.faces[0]!.color).toBe("#fff");
    expect(mirrored.moduleCount).toBe(1);
  });
});
