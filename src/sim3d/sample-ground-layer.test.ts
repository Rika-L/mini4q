import { describe, expect, it } from "vitest";
import type { KLVisualScene } from "../jiangmen/types";
import { CollisionWorld } from "./collision";

function twoLayerScene(): KLVisualScene {
  const plane = (y: number, uid: string) => ({
    type: "road",
    moduleId: uid,
    laneIndex: 0,
    color: "#fff",
    points: [
      { x: -100, y: -100, z: y * 100 },
      { x: 100, y: -100, z: y * 100 },
      { x: 100, y: 100, z: y * 100 },
      { x: -100, y: 100, z: y * 100 },
    ],
  });
  return {
    faces: [plane(0, "lower"), plane(1, "upper")],
    lines: [], ground: [], supports: [], labels: [], difficultyLabels: [], roadPrints: [],
    bounds: { minX: -200, maxX: 200, minY: -100, maxY: 200 },
    extents: {}, moduleCount: 2, crossings: [], cliffCuts: [],
  } as KLVisualScene;
}

describe("sampleGround layer selection", () => {
  it("prefers the guide layer only when the car can reach it", () => {
    const world = new CollisionWorld(twoLayerScene());
    // The upper deck is closer to the guide height, but the car is down on
    // the lower deck and cannot jump a metre upward between physics steps.
    const lower = world.sampleGround(0, 0, 0.045, 2, 1);
    expect(lower?.uid).toBe("lower");

    // Once the car is actually on the upper deck, the same guide height must
    // select it instead of falling through to the lower road.
    const upper = world.sampleGround(0, 0, 1.045, 2, 1);
    expect(upper?.uid).toBe("upper");
  });
});
