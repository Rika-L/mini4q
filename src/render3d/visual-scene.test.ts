import { describe, expect, it } from "vitest";
import { collectHighlightUids, DEFAULT_YAW, resolveSceneYaw } from "./visual-scene";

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

describe("视觉场景选中模块汇总", () => {
  it("空字符串 uid 与 null 选中状态不同，仍进入高亮列表", () => {
    expect(collectHighlightUids(null)).toEqual([]);
    expect(collectHighlightUids(undefined)).toEqual([]);
    expect(collectHighlightUids("")).toEqual([""]);
    expect(collectHighlightUids(null, [""])).toEqual([""]);
  });

  it("合并单个与多选 uid 时去重并忽略非法值", () => {
    expect(collectHighlightUids("a", ["b", "a", "", 42 as never])).toEqual(["a", "b", ""]);
  });
});
