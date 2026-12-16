import { describe, expect, it } from "vitest";
import type { KLVisualScene } from "@/jiangmen/types";
import { buildVisualGeometry } from "./visual-geometry";

describe("S1202 extreme visual coordinates", () => {
  it("keeps scaled vertices finite for huge finite input coordinates", () => {
    const scene = {
      faces: [{
        type: "road",
        color: "#ffffff",
        points: [
          { x: -Number.MAX_VALUE / 2, y: 0, z: 0 },
          { x: Number.MAX_VALUE / 2, y: 0, z: 0 },
          { x: 0, y: 100, z: 0 },
        ],
      }],
      lines: [], ground: [], supports: [], labels: [], difficultyLabels: [], roadPrints: [],
      bounds: { minX: 0, maxX: 0, minY: 0, maxY: 0 },
      extents: {}, moduleCount: 1, crossings: [], cliffCuts: [],
    } as KLVisualScene;

    const geometry = buildVisualGeometry(scene);
    for (const mesh of geometry.meshes) {
      expect(mesh.positions.every(Number.isFinite)).toBe(true);
    }
    expect(Number.isFinite(geometry.bounds.minX)).toBe(true);
    expect(Number.isFinite(geometry.bounds.maxX)).toBe(true);
  });

  it("keeps ordinary coordinates in the rendered mesh", () => {
    const scene = {
      faces: [{
        type: "road",
        color: "#ffffff",
        points: [
          { x: -100, y: 0, z: 0 },
          { x: 100, y: 0, z: 0 },
          { x: 0, y: 100, z: 100 },
        ],
      }],
      lines: [], ground: [], supports: [], labels: [], difficultyLabels: [], roadPrints: [],
      bounds: { minX: 0, maxX: 0, minY: 0, maxY: 0 },
      extents: {}, moduleCount: 1, crossings: [], cliffCuts: [],
    } as KLVisualScene;

    const geometry = buildVisualGeometry(scene);
    expect(geometry.meshes.length).toBeGreaterThan(0);
    expect(geometry.meshes[0]!.positions[0]).toBeCloseTo(-1, 12);
  });
});
