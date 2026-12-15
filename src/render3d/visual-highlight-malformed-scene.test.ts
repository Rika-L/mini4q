import { describe, expect, it } from "vitest";
import type { KLVisualScene } from "@/jiangmen/types";
import { buildVisualHighlight } from "./visual-geometry";

function validScene(): KLVisualScene {
  return {
    faces: [{ type: "road", moduleId: "piece-1", color: "#fff", points: [
      { x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }, { x: 1, y: 0, z: 1 }, { x: 0, y: 0, z: 1 },
    ] }],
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

describe("buildVisualHighlight malformed scene", () => {
  it("returns no highlight without throwing for non-object scenes", () => {
    for (const bad of [null, undefined, 42, "bad", []]) {
      expect(() => buildVisualHighlight(bad as never, ["piece-1"])).not.toThrow();
      expect(buildVisualHighlight(bad as never, ["piece-1"])).toBeNull();
    }
  });

  it("still highlights a valid scene", () => {
    const highlight = buildVisualHighlight(validScene(), ["piece-1"]);
    expect(highlight).not.toBeNull();
    expect(highlight!.indices.length).toBeGreaterThan(0);
  });
});
