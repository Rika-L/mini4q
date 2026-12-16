import { describe, expect, it } from "vitest";
import type { KLVisualScene } from "@/jiangmen/types";
import { buildVisualHighlight } from "./visual-geometry";

function sceneWithEntities(entities: { faces?: unknown[]; lines?: unknown[] }): KLVisualScene {
  return {
    faces: entities.faces ?? [],
    lines: entities.lines ?? [],
    ground: [], supports: [], labels: [], difficultyLabels: [], roadPrints: [],
    bounds: { minX: 0, maxX: 1, minY: 0, maxY: 1 }, extents: {}, moduleCount: 1,
    crossings: [], cliffCuts: [],
  } as unknown as KLVisualScene;
}

function throwingUid(entity: Record<string, unknown>): Record<string, unknown> {
  return new Proxy(entity, {
    get(target, property) {
      if (property === "moduleId" || property === "fromModuleId") throw new Error("bad uid");
      return target[property as keyof typeof target];
    },
  });
}

describe("S1215 malformed highlight uid", () => {
  it("skips entities whose uid getters throw and still highlights valid entities", () => {
    const validFace = {
      moduleId: "target",
      type: "road",
      color: "#fff",
      points: [{ x: 0, y: 0, z: 0 }, { x: 100, y: 0, z: 0 }, { x: 100, y: 100, z: 0 }],
    };
    const scene = sceneWithEntities({
      faces: [
        throwingUid({ type: "road", color: "#000", points: validFace.points }),
        validFace,
      ],
      lines: [throwingUid({ type: "rail", color: "#fff", points: [{ x: 0, y: 0, z: 0 }, { x: 100, y: 0, z: 0 }] })],
    });

    const highlight = buildVisualHighlight(scene, ["target"]);
    expect(highlight).not.toBeNull();
    expect(highlight!.key).toBe("selection-highlight");
    expect(highlight!.indices.length).toBeGreaterThan(0);
  });
});
