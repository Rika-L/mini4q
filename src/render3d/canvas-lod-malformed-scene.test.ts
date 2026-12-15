import { describe, expect, it } from "vitest";
import type { KLVisualScene } from "@/jiangmen";
import { createInteractiveLod } from "./canvas-lod";

function minimalScene(): KLVisualScene {
  return {
    faces: [{ type: "road", color: "#fff", points: [{ x: 0, y: 0, z: 0 }] }],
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

describe("createInteractiveLod malformed scene", () => {
  it("falls back to an empty scene without throwing for non-object scenes", () => {
    for (const bad of [null, undefined, 42, "bad", []]) {
      expect(() => createInteractiveLod(bad as never)).not.toThrow();
      const lod = createInteractiveLod(bad as never);
      expect(lod).toBeTruthy();
      expect(Array.isArray(lod.faces)).toBe(true);
      expect(lod.faces).toEqual([]);
      expect(Array.isArray(lod.lines)).toBe(true);
      expect(lod.lines).toEqual([]);
    }
  });

  it("keeps the normal no-op path for a valid scene within the face budget", () => {
    const original = minimalScene();
    expect(createInteractiveLod(original, { maxFaces: 100, lineStep: 2 })).toBe(original);
  });
});
