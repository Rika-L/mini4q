import { describe, expect, it } from "vitest";
import type { KLVisualScene } from "@/jiangmen";
import { createInteractiveLod } from "./canvas-lod";

function lodScene(): KLVisualScene {
  return {
    faces: [
      { type: "seam-cover", color: "#fff", points: [{ x: 0, y: 0, z: 0 }] },
      { type: "seam-cover", color: "#fff", points: [{ x: 1, y: 0, z: 0 }] },
    ],
    lines: [{ color: "#fff", points: [{ x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }] }],
    ground: [{ x: 0, y: 0, z: 0 }],
    supports: [{ from: { x: 0, y: 0, z: 0 }, to: { x: 1, y: 0, z: 0 } }],
    labels: [],
    difficultyLabels: [],
    roadPrints: [],
    bounds: { minX: 0, maxX: 1, minY: 0, maxY: 1 },
    extents: {},
    moduleCount: 1,
    crossings: [],
    cliffCuts: [],
  } as KLVisualScene;
}

describe("S1209 interactive LOD mutation isolation", () => {
  it("does not let source scene mutations leak into cached LOD geometry", () => {
    const scene = lodScene();
    const options = { maxFaces: 1, lineStep: 2 };
    const first = createInteractiveLod(scene, options);

    scene.ground.push({ x: 9, y: 0, z: 0 });
    scene.supports.push({ from: { x: 0, y: 0, z: 0 }, to: { x: 2, y: 0, z: 0 } });

    const second = createInteractiveLod(scene, options);
    expect(second).toBe(first);
    expect(second.ground).toHaveLength(1);
    expect(second.supports).toHaveLength(1);
  });
});
