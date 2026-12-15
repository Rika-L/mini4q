import { describe, expect, it } from "vitest";
import type { KLVisualScene } from "../jiangmen/types";
import { CollisionWorld } from "./collision";

function brokenContainer(): unknown {
  return new Proxy({}, {
    get(_target, property) {
      if (property === "length") return 1;
      throw new TypeError(`unexpected access: ${String(property)}`);
    },
  });
}

function makeScene(faces: unknown): KLVisualScene {
  return {
    faces,
    lines: [], ground: [], supports: [], labels: [], difficultyLabels: [], roadPrints: [],
    bounds: { minX: 0, maxX: 1, minY: 0, maxY: 1 },
    extents: {}, moduleCount: 1, crossings: [], cliffCuts: [],
  } as KLVisualScene;
}

describe("CollisionWorld malformed faces container", () => {
  it("treats non-array faces as empty without touching index properties", () => {
    for (const bad of [brokenContainer(), null, undefined, 42, "faces", { length: 3 }]) {
      expect(() => new CollisionWorld(makeScene(bad))).not.toThrow();
      expect(new CollisionWorld(makeScene(bad)).triangles).toHaveLength(0);
    }
  });
});
