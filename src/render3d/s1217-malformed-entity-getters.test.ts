import { describe, expect, it } from "vitest";
import type { KLVisualScene } from "@/jiangmen/types";
import { buildVisualGeometry, buildVisualHighlight } from "./visual-geometry";

const quad = [
  { x: 0, y: 0, z: 0 },
  { x: 100, y: 0, z: 0 },
  { x: 100, y: 100, z: 0 },
];

function throwingEntity(property: string, fallback: Record<string, unknown>): Record<string, unknown> {
  return new Proxy(fallback, {
    get(target, key) {
      if (key === property) throw new Error(`bad ${property}`);
      return target[key as string];
    },
  });
}

function sceneWithFaces(faces: unknown[]): KLVisualScene {
  return {
    faces, lines: [], ground: [], supports: [], labels: [], difficultyLabels: [], roadPrints: [],
    bounds: { minX: 0, maxX: 1, minY: 0, maxY: 1 }, extents: {}, moduleCount: 1, crossings: [], cliffCuts: [],
  } as unknown as KLVisualScene;
}

describe("S1217 malformed visual entity getters", () => {
  it.each(["points", "type", "paintLayer"])("buildVisualGeometry skips faces with a throwing %s getter", (property) => {
    const scene = sceneWithFaces([
      throwingEntity(property, { type: "road", color: "#fff", points: quad }),
      { type: "road", color: "#fff", points: quad },
    ]);
    let geometry: ReturnType<typeof buildVisualGeometry> | undefined;
    expect(() => { geometry = buildVisualGeometry(scene); }).not.toThrow();
    expect(geometry).toBeDefined();
    expect(geometry!.meshes.some((mesh) => mesh.indices.length > 0)).toBe(true);
  });

  it("buildVisualHighlight skips faces with a throwing points getter", () => {
    const scene = sceneWithFaces([
      throwingEntity("points", { moduleId: "target", type: "road", color: "#fff", points: quad }),
      { moduleId: "target", type: "road", color: "#fff", points: quad },
    ]);
    let highlight: ReturnType<typeof buildVisualHighlight> | undefined;
    expect(() => { highlight = buildVisualHighlight(scene, ["target"]); }).not.toThrow();
    expect(highlight).not.toBeNull();
    expect(highlight!.indices.length).toBeGreaterThan(0);
  });
});
