import { describe, expect, it } from "vitest";
import type { KLVisualScene } from "@/jiangmen/types";
import { buildVisualGeometry } from "./visual-geometry";

function validScene(): KLVisualScene {
  return {
    faces: [{ type: "road", color: "#fff", points: [{ x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }, { x: 1, y: 0, z: 1 }] }],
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

describe("buildVisualGeometry malformed scene", () => {
  it("returns empty geometry without throwing for non-object scenes", () => {
    for (const bad of [null, undefined, 42, "bad", []]) {
      expect(() => buildVisualGeometry(bad as never)).not.toThrow();
      const geometry = buildVisualGeometry(bad as never);
      expect(geometry).toBeTruthy();
      expect(geometry.meshes).toEqual([]);
      expect(geometry.bounds).toEqual({ minX: 0, maxX: 0, minY: 0, maxY: 0, minZ: 0, maxZ: 0 });
    }
  });

  it("still builds meshes for a valid scene", () => {
    const geometry = buildVisualGeometry(validScene());
    expect(geometry.meshes.length).toBeGreaterThan(0);
    expect(Number.isFinite(geometry.bounds.minX)).toBe(true);
  });
});
