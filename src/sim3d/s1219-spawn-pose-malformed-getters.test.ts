import { describe, expect, it } from "vitest";
import type { KLVisualScene } from "@/jiangmen/types";
import { startPoseForLane } from "./vehicle";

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
  laneIndex: 2,
  moduleId: "start",
  points: quad,
};

describe("S1219 spawn pose malformed getters", () => {
  it.each(["type", "points", "laneIndex", "moduleId"])("skips a face with a throwing %s getter", (property) => {
    const badFace = throwingFace(property, validFace);
    const scene = sceneWithFaces([badFace, validFace]);
    let pose: ReturnType<typeof startPoseForLane> | undefined;
    expect(() => { pose = startPoseForLane(scene, 2, { startUid: "start" }); }).not.toThrow();
    expect(pose).not.toBeNull();
    for (const value of [pose!.position.x, pose!.position.y, pose!.position.z, pose!.yaw]) {
      expect(Number.isFinite(value)).toBe(true);
    }
  });
});
