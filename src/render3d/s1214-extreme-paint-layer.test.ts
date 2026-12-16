import { describe, expect, it } from "vitest";
import type { KLVisualScene } from "@/jiangmen/types";
import { buildVisualGeometry } from "./visual-geometry";

function sceneWithPaintLayer(paintLayer: unknown): KLVisualScene {
  const quad = [
    { x: 0, y: 0, z: 0 },
    { x: 100, y: 0, z: 0 },
    { x: 100, y: 100, z: 0 },
    { x: 0, y: 100, z: 0 },
  ];
  return {
    faces: [{ type: "road", color: "#fff", points: quad, paintLayer }],
    lines: [], ground: [], supports: [], labels: [], difficultyLabels: [], roadPrints: [],
    bounds: { minX: 0, maxX: 1, minY: 0, maxY: 1 }, extents: {}, moduleCount: 1, crossings: [], cliffCuts: [],
  } as unknown as KLVisualScene;
}

describe("S1214 extreme visual paint layer", () => {
  it("keeps mesh keys and render orders finite for a huge finite paintLayer", () => {
    const geometry = buildVisualGeometry(sceneWithPaintLayer(Number.MAX_VALUE));
    expect(geometry.meshes.length).toBeGreaterThan(0);
    for (const mesh of geometry.meshes) {
      expect(Number.isFinite(mesh.renderOrder), `${mesh.key}: ${mesh.renderOrder}`).toBe(true);
      expect(Number.isFinite(mesh.polygonOffsetFactor), `${mesh.key}: ${mesh.polygonOffsetFactor}`).toBe(true);
      expect(Number.isFinite(mesh.polygonOffsetUnits), `${mesh.key}: ${mesh.polygonOffsetUnits}`).toBe(true);
    }
  });
});
