import { describe, expect, it } from "vitest";
import type { KLVisualScene } from "@/jiangmen/types";
import { buildVisualGeometry } from "./visual-geometry";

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

function brokenContainer(): unknown {
  return new Proxy({}, {
    get(_target, property) {
      if (property === "length") return 1;
      throw new TypeError(`unexpected access: ${String(property)}`);
    },
  });
}

describe("buildVisualGeometry malformed ground/supports containers", () => {
  it("treats non-array ground as empty without touching index properties", () => {
    const scene = makeScene({ ground: brokenContainer() as never });
    expect(() => buildVisualGeometry(scene)).not.toThrow();
    expect(buildVisualGeometry(scene).meshes).toHaveLength(0);
  });

  it("treats non-array supports as empty without touching index properties", () => {
    const scene = makeScene({ supports: brokenContainer() as never });
    expect(() => buildVisualGeometry(scene)).not.toThrow();
    expect(buildVisualGeometry(scene).meshes).toHaveLength(0);
  });
});
