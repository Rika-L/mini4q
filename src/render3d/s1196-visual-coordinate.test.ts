import { describe, expect, it } from "vitest";
import type { KLVisualScene } from "@/jiangmen/types";
import { buildVisualGeometry } from "./visual-geometry";

const hostile = () => ({ valueOf() { throw new Error("bad coordinate"); } });

function sceneWithBadCoordinate(value: unknown): KLVisualScene {
  return {
    faces: [{
      type: "road",
      color: "#ffffff",
      points: [
        { x: value, y: 0, z: 0 },
        { x: 100, y: 0, z: 0 },
        { x: 100, y: 100, z: 0 },
      ],
    }],
    lines: [{ type: "rail", color: "#ffffff", points: [{ x: value, y: 0, z: 0 }, { x: 10, y: 0, z: 0 }] }],
    ground: [{ x: value, y: 0, z: 0 }, { x: 100, y: 100, z: 0 }, { x: 100, y: 0, z: 0 }],
    supports: [{ from: { x: value, y: 0, z: 0 }, to: { x: 0, y: 0, z: 10 } }],
    labels: [],
    difficultyLabels: [],
    roadPrints: [],
    bounds: { minX: 0, maxX: 0, minY: 0, maxY: 0 },
    extents: {},
    moduleCount: 1,
    crossings: [],
    cliffCuts: [],
  } as KLVisualScene;
}

describe("S1196 visual geometry malformed coordinates", () => {
  it("skips coordinates that cannot be coerced to finite numbers", () => {
    for (const bad of [Symbol("x"), hostile()]) {
      expect(() => buildVisualGeometry(sceneWithBadCoordinate(bad))).not.toThrow();
      for (const mesh of buildVisualGeometry(sceneWithBadCoordinate(bad)).meshes) {
        expect(mesh.positions.every(Number.isFinite)).toBe(true);
      }
    }
  });
});
