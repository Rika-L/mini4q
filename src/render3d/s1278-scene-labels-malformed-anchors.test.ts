import { describe, expect, it } from "vitest";
import { collectSceneLabels } from "./visual-scene";

function labelWithThrowingCoordinate(property: string): Record<string, unknown> {
  const point = new Proxy({ x: 1, y: 2, z: 3 }, {
    get(target, key) {
      if (key === property) throw new Error(`bad ${property}`);
      return (target as Record<string, unknown>)[key as string];
    },
  });
  return { point, text: "标注" };
}

describe("S1278 scene labels malformed anchors", () => {
  it.each(["x", "y", "z"])("skips labels whose anchor %s getter throws", (property) => {
    const good = { point: { x: 0, y: 0, z: 0 }, text: "正常" };
    const labels: readonly unknown[] = [labelWithThrowingCoordinate(property), good];
    expect(() => collectSceneLabels({ labels } as never, true)).not.toThrow();
    const result = collectSceneLabels({ labels } as never, true);
    expect(result).toHaveLength(1);
    expect(result[0]).toBe(good);
  });

  it("keeps labels with a missing z coordinate", () => {
    const labels = [{ point: { x: 1, y: 2 }, text: "无高度" }];
    expect(collectSceneLabels({ labels } as never, true)).toHaveLength(1);
  });

  it("still collects from difficultyLabels", () => {
    const scene = { labels: [], difficultyLabels: [{ point: { x: 1, y: 2, z: 3 }, text: "难点" }] };
    expect(collectSceneLabels(scene as never, true)).toHaveLength(1);
  });
});
