import { describe, expect, it } from "vitest";
import type { KLVisualScene } from "@/jiangmen";
import { createInteractiveLod } from "./canvas-lod";

function scene(linePoints: unknown[]): KLVisualScene {
  return {
    faces: Array.from({ length: 20 }, (_, index) => ({
      type: "road",
      color: "#fff",
      points: [{ x: index, y: 0, z: 0 }],
    })),
    lines: [{ color: "#fff", points: linePoints }],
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

describe("S1067 interactive LOD malformed line points", () => {
  it("drops invalid line points instead of passing them to the renderer", () => {
    const original = scene([
      { x: 0, y: 0, z: 0 },
      null,
      { x: 2, y: 0, z: 0 },
      undefined,
      { x: 4, y: 0, z: 0 },
    ]);
    const lod = createInteractiveLod(original, { maxFaces: 5, lineStep: 2 });

    expect(lod.lines).toHaveLength(1);
    expect(lod.lines[0]!.points).toEqual([
      { x: 0, y: 0, z: 0 },
      { x: 4, y: 0, z: 0 },
    ]);
    expect(lod.lines[0]!.points.every((point) => point != null && typeof point === "object")).toBe(true);
  });
});
