import { describe, expect, it } from "vitest";
import type { KLVisualScene } from "../jiangmen/types";
import { startPoseForLane } from "./vehicle";

function makeScene(faces: unknown[]): KLVisualScene {
  return {
    faces,
    lines: [], ground: [], supports: [], labels: [], difficultyLabels: [], roadPrints: [],
    bounds: { minX: 0, maxX: 900, minY: -20, maxY: 20 },
    extents: {}, moduleCount: 2, crossings: [], cliffCuts: [],
  } as KLVisualScene;
}

function road(moduleId: string, x: number, z: number) {
  return {
    type: "road",
    moduleId,
    laneIndex: 2,
    color: "#fff",
    points: [
      { x: x * 100, y: -20, z: 0 },
      { x: (x + 1) * 100, y: -20, z: 0 },
      { x: (x + 1) * 100, y: 20, z },
      { x: x * 100, y: 20, z: 0 },
    ],
  };
}

describe("startPoseForLane honors the requested start module", () => {
  it("does not fall back to a different module when the start face is malformed", () => {
    const scene = makeScene([road("start", 0, Number.NaN), road("other", 8, 0)]);
    const pose = startPoseForLane(scene, 2, { startUid: "start", hint: { x: 0, z: 0 } });
    expect(pose).toBeNull();
  });

  it("still falls back to same-lane faces when no start module is requested", () => {
    const scene = makeScene([road("start", 0, Number.NaN), road("other", 8, 0)]);
    const pose = startPoseForLane(scene, 2, { hint: { x: 0, z: 0 } });
    expect(pose).not.toBeNull();
    expect(pose!.position.x).toBeGreaterThan(7);
  });
});
