import { describe, expect, it } from "vitest";
import type { KLVisualFace, KLVisualScene } from "@/jiangmen";
import { createInteractiveLod } from "./canvas-lod";

function face(type: string, index: number): KLVisualFace {
  return { type, color: "#fff", points: [{ x: index, y: 0, z: 0 }] };
}

function scene(faces: unknown[]): KLVisualScene {
  return {
    faces,
    lines: [],
    ground: [],
    supports: [],
    labels: [],
    difficultyLabels: [],
    roadPrints: [],
    bounds: { minX: 0, maxX: 1, minY: 0, maxY: 1 },
    extents: {},
    moduleCount: 1,
    crossings: [],
    cliffCuts: [],
  } as KLVisualScene;
}

describe("createInteractiveLod over-limit malformed faces", () => {
  it("skips null entries and retains valid faces when face count exceeds maxFaces", () => {
    const faces: unknown[] = [
      null,
      undefined,
      face("road", 1),
      face("seam-cover", 2),
      { color: "#fff", points: [] },
      ...Array.from({ length: 20 }, (_, index) => face("seam-cover", index + 3)),
    ];
    const original = scene(faces);

    expect(() => createInteractiveLod(original, { maxFaces: 5, lineStep: 2 })).not.toThrow();
    const lod = createInteractiveLod(original, { maxFaces: 5, lineStep: 2 });
    expect(lod.faces.length).toBeLessThanOrEqual(5);
    expect(lod.faces.every((item) => item != null && typeof item === "object")).toBe(true);
    expect(lod.faces.some((item) => (item as KLVisualFace).type === "road")).toBe(true);
  });
});
