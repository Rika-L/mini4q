import { describe, expect, it } from "vitest";
import { DEFAULT_YAW, resolveSceneYaw } from "./visual-scene";

describe("视觉场景取景角", () => {
  it("保留有限的 previewYaw", () => {
    expect(resolveSceneYaw(0)).toBe(0);
    expect(resolveSceneYaw(-Math.PI / 4)).toBe(-Math.PI / 4);
    expect(resolveSceneYaw(Math.PI)).toBe(Math.PI);
  });

  it("非有限或缺失的 previewYaw 回退到默认角度", () => {
    expect(resolveSceneYaw(undefined)).toBe(DEFAULT_YAW);
    for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      expect(resolveSceneYaw(bad)).toBe(DEFAULT_YAW);
    }
  });
});
