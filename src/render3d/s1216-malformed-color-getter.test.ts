import { describe, expect, it } from "vitest";
import type { KLVisualScene } from "@/jiangmen/types";
import { buildVisualGeometry } from "./visual-geometry";

function sceneWithColorThrowingEntities(): KLVisualScene {
  const quad = [
    { x: 0, y: 0, z: 0 },
    { x: 100, y: 0, z: 0 },
    { x: 100, y: 100, z: 0 },
  ];
  const throwingColor = () => new Proxy({}, {
    get(target, property) {
      if (property === "color") throw new Error("bad color");
      return (target as Record<string, unknown>)[property as string];
    },
  });
  return {
    faces: [
      Object.assign(throwingColor(), { type: "road", points: quad }),
      { type: "road", color: "#ffffff", points: quad },
    ],
    lines: [
      Object.assign(throwingColor(), { points: [quad[0], quad[1]] }),
      { color: "#ffffff", points: [quad[0], quad[1]] },
    ],
    ground: [], supports: [], labels: [], difficultyLabels: [], roadPrints: [],
    bounds: { minX: 0, maxX: 1, minY: 0, maxY: 1 }, extents: {}, moduleCount: 1,
    crossings: [], cliffCuts: [],
  } as unknown as KLVisualScene;
}

describe("S1216 malformed visual color", () => {
  it("skips throwing color getters while keeping valid geometry", () => {
    let geometry: ReturnType<typeof buildVisualGeometry> | undefined;
    expect(() => { geometry = buildVisualGeometry(sceneWithColorThrowingEntities()); }).not.toThrow();
    expect(geometry).toBeDefined();
    expect(geometry!.meshes.length).toBeGreaterThan(0);
    for (const mesh of geometry!.meshes) {
      expect(mesh.positions.every(Number.isFinite)).toBe(true);
    }
  });
});
