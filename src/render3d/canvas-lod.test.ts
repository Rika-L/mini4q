import { describe, expect, it } from "vitest";
import type { KLVisualFace, KLVisualScene } from "@/jiangmen";
import { CANVAS_INTERACTIVE_LOD, createInteractiveLod } from "./canvas-lod";

function face(type: string, index: number): KLVisualFace {
  return { type, color: "#fff", points: [{ x: index, y: 0, z: 0 }] };
}

function scene(faces: KLVisualFace[]): KLVisualScene {
  return {
    faces,
    lines: [{ points: [0, 1, 2, 3, 4, 5, 6].map((i) => ({ x: i, y: 0, z: 0 })) }],
    ground: [],
    supports: [],
    labels: [],
    difficultyLabels: [{ text: "标注" }],
    roadPrints: [],
    bounds: { minX: 0, maxX: 1, minY: 0, maxY: 1 },
    extents: {},
    moduleCount: 1,
    crossings: [],
    cliffCuts: [],
  } as KLVisualScene;
}

describe("createInteractiveLod", () => {
  it("面数未超限时直接复用原场景", () => {
    const original = scene([face("road", 0), face("wall", 1)]);
    expect(createInteractiveLod(original, { maxFaces: 100, lineStep: 2 })).toBe(original);
  });

  it("同一场景同一配置重复调用复用同一份 LOD", () => {
    const original = scene(Array.from({ length: 600 }, (_, i) => face("seam-cover", i)));
    const options = { maxFaces: 200, lineStep: 3 };
    const first = createInteractiveLod(original, options);
    expect(createInteractiveLod(original, options)).toBe(first);
    expect(createInteractiveLod(original, { ...options })).toBe(first);
    expect(createInteractiveLod(original, { maxFaces: 100, lineStep: 3 })).not.toBe(first);
  });

  it("超限后保留主体面并把面数压到上限", () => {
    const faces = [
      ...Array.from({ length: 400 }, (_, i) => face("road", i)),
      ...Array.from({ length: 400 }, (_, i) => face("base", i)),
      ...Array.from({ length: 400 }, (_, i) => face("seam-cover", i)),
    ];
    const lod = createInteractiveLod(scene(faces), { maxFaces: 200, lineStep: 2 });
    expect(lod.faces.length).toBeLessThanOrEqual(200);
    expect(lod.faces.every((f) => f.type !== "seam-cover")).toBe(true);
    expect(faces).toHaveLength(1200);
  });

  it("简化线条点位并移除交互标注", () => {
    const lod = createInteractiveLod(scene(Array.from({ length: 1000 }, (_, i) => face("road", i))), { maxFaces: 10, lineStep: 3 });
    expect(lod.lines[0]!.points).toHaveLength(3);
    expect(lod.lines[0]!.points.map((point) => point.x)).toEqual([0, 3, 6]);
    expect(lod.difficultyLabels).toHaveLength(0);
  });

  it("默认配置把两万多面压到三千以内", () => {
    const faces = Array.from({ length: 27272 }, (_, i) => face(i % 3 === 0 ? "road" : "seam-cover", i));
    const lod = createInteractiveLod(scene(faces));
    expect(lod.faces.length).toBeLessThanOrEqual(CANVAS_INTERACTIVE_LOD.maxFaces);
  });

  it("非法 lineStep/maxFaces 回退到安全值而不丢点", () => {
    const original = scene(Array.from({ length: 600 }, (_, i) => face("seam-cover", i)));
    const lod = createInteractiveLod(original, { maxFaces: 200, lineStep: 0 });
    expect(lod.lines[0]!.points).toHaveLength(7);
    expect(lod.faces.length).toBeLessThanOrEqual(200);
  });

  it("空 options 回退到默认配置而不是抛错", () => {
    const original = scene(Array.from({ length: 600 }, (_, i) => face("seam-cover", i)));
    const expected = createInteractiveLod(scene(original.faces.slice()), CANVAS_INTERACTIVE_LOD);
    const lod = createInteractiveLod(original, null as never);
    expect(lod.faces.length).toBeLessThanOrEqual(CANVAS_INTERACTIVE_LOD.maxFaces);
    expect(lod.lines[0]!.points.map((point) => point.x)).toEqual(expected.lines[0]!.points.map((point) => point.x));
  });

  it("线条缺失点集时跳过该线而不是抛错", () => {
    const base = scene(Array.from({ length: 600 }, (_, index) => face("seam-cover", index)));
    for (const bad of [undefined, null] as const) {
      const original = { ...base, lines: [{ color: "#fff", points: bad }] } as unknown as KLVisualScene;
      const lod = createInteractiveLod(original, { maxFaces: 10, lineStep: 2 });
      expect(lod.lines).toHaveLength(0);
      expect(lod.faces.length).toBeLessThanOrEqual(10);
    }
  });

  it("损坏的面容器按空列表处理而不是抛错", () => {
    const base = scene(Array.from({ length: 600 }, (_, index) => face("seam-cover", index)));
    for (const bad of [null, undefined, "bad", { length: 10 }] as const) {
      const original = { ...base, faces: bad } as unknown as KLVisualScene;
      expect(() => createInteractiveLod(original, { maxFaces: 10, lineStep: 2 })).not.toThrow();
      const lod = createInteractiveLod(original, { maxFaces: 10, lineStep: 2 });
      expect(Array.isArray(lod.faces)).toBe(true);
      expect(lod.faces.length).toBeLessThanOrEqual(10);
    }
  });
});
