import { describe, expect, it } from "vitest";
import type { KLVisualScene } from "@/jiangmen/types";
import { buildVisualGeometry, buildVisualHighlight } from "./visual-geometry";

function makeScene(partial: Partial<KLVisualScene> = {}): KLVisualScene {
  return {
    faces: [],
    lines: [],
    ground: [],
    supports: [],
    labels: [],
    difficultyLabels: [],
    roadPrints: [],
    bounds: { minX: 0, maxX: 0, minY: 0, maxY: 0 },
    extents: {},
    moduleCount: 1,
    crossings: [],
    cliffCuts: [],
    ...partial,
  } as KLVisualScene;
}

const validFace = {
  type: "road",
  color: "#ffffff",
  moduleId: "piece-1",
  points: [
    { x: 0, y: 0, z: 0 },
    { x: 100, y: 0, z: 0 },
    { x: 100, y: 100, z: 0 },
    { x: 0, y: 100, z: 0 },
  ],
};

describe("visual geometry tolerates malformed array entries", () => {
  it("skips null faces, lines and supports without aborting the build", () => {
    const scene = makeScene({
      ground: [null, { x: 0, y: 0, z: 0 }, { x: 100, y: 100, z: 0 }] as never,
      faces: [null, validFace, undefined] as never,
      lines: [
        null,
        { type: "rail", color: "#ffffff", points: [{ x: 0, y: 0, z: 1 }, { x: 10, y: 0, z: 1 }] },
      ] as never,
      supports: [null, { from: { x: 0, y: 0, z: 0 }, to: { x: 0, y: 0, z: 10 } }] as never,
    });

    expect(() => buildVisualGeometry(scene)).not.toThrow();
    const geometry = buildVisualGeometry(scene);
    for (const mesh of geometry.meshes) {
      for (const value of mesh.positions) expect(Number.isFinite(value)).toBe(true);
    }
    const faces = geometry.meshes.find((mesh) => mesh.key === "faces");
    expect(faces).toBeDefined();
    expect(faces!.positions.length).toBe(12);
  });

  it("buildVisualHighlight skips null faces and lines", () => {
    const scene = makeScene({
      faces: [null, validFace, undefined] as never,
      lines: [
        null,
        { moduleId: "piece-1", type: "rail", color: "#ffffff", points: [{ x: 0, y: 0, z: 1 }, { x: 10, y: 0, z: 1 }] },
      ] as never,
    });

    expect(() => buildVisualHighlight(scene, ["piece-1"])).not.toThrow();
    const highlight = buildVisualHighlight(scene, ["piece-1"]);
    expect(highlight).not.toBeNull();
    expect(highlight!.key).toBe("selection-highlight");
  });
});
