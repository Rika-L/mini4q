import { describe, expect, it } from "vitest";
import { buildVisualGeometry } from "./visual-geometry";
import type { KLVisualScene } from "@/jiangmen/types";

function sceneWithLines(): KLVisualScene {
  const point = (x: number) => ({ x, y: 0, z: 0 });
  return {
    faces: [
      { type: "road", color: "#ffffff", paintLayer: 2, points: [point(0), point(10), point(10)] },
    ],
    lines: [
      { color: "#ff0000", paintLayer: 2, points: [point(0), point(10)] },
      { color: "#00ff00", paintLayer: 0, points: [point(0), point(10)] },
    ],
    ground: [], supports: [], labels: [], difficultyLabels: [], roadPrints: [],
    bounds: { minX: 0, maxX: 10, minY: 0, maxY: 10 },
    extents: {}, moduleCount: 1, crossings: [], cliffCuts: [],
  } as KLVisualScene;
}

describe("visual geometry line paint layers", () => {
  it("线的 paintLayer 应与面同样参与 renderOrder，避免被高层面盖住", () => {
    const geometry = buildVisualGeometry(sceneWithLines());
    const railMeshes = geometry.meshes.filter((mesh) => mesh.key.startsWith("rail"));
    expect(railMeshes.length).toBeGreaterThan(1);
    expect(Math.max(...railMeshes.map((mesh) => mesh.renderOrder ?? 0))).toBeGreaterThan(20);
  });
});
