import { describe, expect, it } from "vitest";
import type { KLVisualScene } from "@/jiangmen/types";
import { CollisionWorld } from "./collision";

const quad = [
  { x: 0, y: 0, z: 0 },
  { x: 100, y: 0, z: 0 },
  { x: 100, y: 100, z: 0 },
  { x: 0, y: 100, z: 0 },
];

function throwingFace(property: string, fallback: Record<string, unknown>): Record<string, unknown> {
  return new Proxy(fallback, {
    get(target, key) {
      if (key === property) throw new Error(`bad ${property}`);
      return target[key as string];
    },
  });
}

function sceneWithFaces(faces: unknown[]): KLVisualScene {
  return {
    faces,
    lines: [], ground: [], supports: [], labels: [], difficultyLabels: [], roadPrints: [],
    bounds: { minX: 0, maxX: 1, minY: 0, maxY: 1 }, extents: {}, moduleCount: 1,
    crossings: [], cliffCuts: [],
  } as unknown as KLVisualScene;
}

const validFace = {
  type: "road",
  drivable: true,
  laneIndex: 2,
  moduleId: "start",
  points: quad,
};

const validWall = {
  type: "wall",
  laneIndex: null,
  moduleId: "wall",
  crossable: true,
  points: quad,
};

describe("S1222 collision malformed getters", () => {
  it.each(["type", "points", "drivable", "moduleId", "laneIndex", "crossable"])(
    "builds a collision world despite a throwing %s getter",
    (property) => {
      const fallback = property === "crossable" ? validWall : validFace;
      const badFace = throwingFace(property, fallback);
      const scene = sceneWithFaces([badFace, validFace]);
      let world: CollisionWorld | undefined;
      expect(() => {
        world = new CollisionWorld(scene);
      }).not.toThrow();
      expect(world!.triangles.length).toBeGreaterThan(0);
    },
  );
});
