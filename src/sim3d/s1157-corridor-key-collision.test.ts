import { describe, expect, it } from "vitest";
import type { KLVisualScene } from "@/jiangmen/types";
import { CorridorGuide } from "./corridor";

function sceneWithRoadFaces(faces: KLVisualScene["faces"]): KLVisualScene {
  return {
    faces,
    lines: [],
    ground: [],
    supports: [],
    labels: [],
    difficultyLabels: [],
    roadPrints: [],
    bounds: { minX: 0, maxX: 0, minY: 0, maxY: 0 },
    extents: {},
    moduleCount: 2,
    crossings: [],
    cliffCuts: [],
  } as KLVisualScene;
}

describe("S1157 corridor spatial keys", () => {
  it("does not connect road faces separated vertically when packed keys overflow", () => {
    const face = (heightCm: number, forwardCm: number) => ({
      type: "road",
      color: "#ffffff",
      points: [
        { x: 0, y: forwardCm, z: heightCm },
        { x: 100, y: forwardCm, z: heightCm },
        { x: 100, y: forwardCm, z: heightCm },
        { x: 0, y: forwardCm, z: heightCm },
      ],
    });
    const scene = sceneWithRoadFaces([
      face(0, 2) as KLVisualScene["faces"][number],
      face(512, 0) as KLVisualScene["faces"][number],
    ]);

    const guide = CorridorGuide.build(scene);
    expect(guide.waypoints).toHaveLength(1);
  });
});
