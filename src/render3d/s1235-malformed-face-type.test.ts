import { describe, expect, it } from "vitest";
import type { KLVisualScene } from "@/jiangmen/types";
import { buildVisualGeometry } from "./visual-geometry";

const quad = [
  { x: 0, y: 0, z: 0 },
  { x: 100, y: 0, z: 0 },
  { x: 100, y: 100, z: 0 },
];

function sceneWithFaces(faces: unknown[]): KLVisualScene {
  return {
    faces, lines: [], ground: [], supports: [], labels: [], difficultyLabels: [], roadPrints: [],
    bounds: { minX: 0, maxX: 1, minY: 0, maxY: 1 }, extents: {}, moduleCount: 1, crossings: [], cliffCuts: [],
  } as unknown as KLVisualScene;
}

describe("S1235 malformed face type", () => {
  it("does not throw when a face type object has a throwing toString", () => {
    const hostileType = {
      toString() { throw new Error("bad toString"); },
      valueOf() { throw new Error("bad valueOf"); },
    };
    const scene = sceneWithFaces([
      { type: hostileType, color: "#fff", points: quad },
      { type: "road", color: "#fff", points: quad },
    ]);

    let geometry: ReturnType<typeof buildVisualGeometry> | undefined;
    expect(() => { geometry = buildVisualGeometry(scene); }).not.toThrow();
    expect(geometry!.meshes.some((mesh) => mesh.indices.length > 0)).toBe(true);
  });
});
