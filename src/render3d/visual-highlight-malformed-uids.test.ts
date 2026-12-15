import { describe, expect, it } from "vitest";
import type { KLVisualScene } from "@/jiangmen/types";
import { buildVisualHighlight } from "./visual-geometry";

function makeScene(): KLVisualScene {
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

describe("buildVisualHighlight malformed uids container", () => {
  it("treats non-array uids as empty without touching index properties", () => {
    const scene = makeScene();
    for (const bad of [brokenContainer(), null, undefined, 42, "a"]) {
      expect(() => buildVisualHighlight(scene, bad as never)).not.toThrow();
      expect(buildVisualHighlight(scene, bad as never)).toBeNull();
    }
  });
});
