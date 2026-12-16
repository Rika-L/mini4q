import { describe, expect, it } from "vitest";
import type { KLVisualScene } from "@/jiangmen/types";
import { buildVisualGeometry } from "./visual-geometry";

function sceneWithFaces(faces: unknown[]): KLVisualScene {
  return {
    faces,
    lines: [],
    ground: [],
    supports: [],
    labels: [],
    difficultyLabels: [],
    roadPrints: [],
    bounds: { minX: 0, maxX: 0, minY: 0, maxY: 0 },
    extents: {},
    moduleCount: 2,
    crossings: [],
    cliffCuts: [],
  } as KLVisualScene;
}

describe("S1082 visual geometry bounds", () => {
  it("ignores vertices from faces that produce no triangles", () => {
    const validFace = {
      type: "road",
      moduleId: "valid",
      color: "#ffffff",
      points: [
        { x: 0, y: 0, z: 0 },
        { x: 100, y: 0, z: 0 },
        { x: 100, y: 100, z: 0 },
        { x: 0, y: 100, z: 0 },
      ],
    };
    // Only two finite vertices: addKlPolygon writes them but emits no indices,
    // so this face contributes nothing drawable yet pollutes the builder bounds.
    const degenerateFace = {
      type: "road",
      moduleId: "degenerate",
      color: "#ffffff",
      points: [
        { x: 100000, y: 100000, z: 0 },
        { x: 100001, y: 100001, z: 0 },
        null,
      ],
    };
    const geometry = buildVisualGeometry(sceneWithFaces([validFace, degenerateFace]));
    expect(geometry.bounds.maxX).toBeCloseTo(1, 6);
    expect(geometry.bounds.maxY).toBeCloseTo(0, 6);
  });
});
