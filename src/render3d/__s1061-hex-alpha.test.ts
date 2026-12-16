import { describe, expect, it } from "vitest";
import type { KLVisualScene } from "@/jiangmen";
import { buildVisualGeometry } from "./visual-geometry";

function sceneWithDrop(color: string): KLVisualScene {
  const quad = [
    { x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 },
    { x: 1, y: 1, z: 0 }, { x: 0, y: 1, z: 0 },
  ];
  return {
    faces: [{ type: "drop-face", moduleId: "m", color, points: quad }],
    lines: [], ground: [], supports: [], labels: [], difficultyLabels: [], roadPrints: [],
    bounds: { minX: 0, maxX: 1, minY: 0, maxY: 1 },
    extents: {}, moduleCount: 1, crossings: [], cliffCuts: [],
  } as KLVisualScene;
}

function dropOpacity(color: string): number | undefined {
  return buildVisualGeometry(sceneWithDrop(color)).meshes.find((m) => m.key === "drop-face")?.opacity;
}

describe("drop-face hex color alpha", () => {
  it("honours 4-digit #rgba shorthand alpha", () => {
    expect(dropOpacity("#f008")).toBeCloseTo(136 / 255, 5);
    expect(dropOpacity("#fff0")).toBe(0);
    expect(dropOpacity("#ffff")).toBe(1);
  });

  it("keeps 8-digit and 3-digit behavior unchanged", () => {
    expect(dropOpacity("#ff000000")).toBe(0);
    expect(dropOpacity("#f00")).toBe(1);
  });
});
