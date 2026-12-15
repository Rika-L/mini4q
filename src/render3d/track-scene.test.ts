import { describe, expect, it } from "vitest";
import { shouldFlattenSelectionColor } from "./track-scene";

describe("3D 选中高亮配色", () => {
  it("拱形模块即使只在多选列表里也不覆盖柔和配色", () => {
    const archUids = new Set(["arch"]);
    expect(shouldFlattenSelectionColor(archUids, "normal", ["arch"])).toBe(false);
    expect(shouldFlattenSelectionColor(archUids, null, ["arch"])).toBe(false);
    expect(shouldFlattenSelectionColor(archUids, "arch")).toBe(false);
  });

  it("没有选中拱形模块时保留原来的扁平蓝色高亮", () => {
    const archUids = new Set(["arch"]);
    expect(shouldFlattenSelectionColor(archUids, "normal", ["other"])).toBe(true);
    expect(shouldFlattenSelectionColor(archUids, null, [])).toBe(true);
    expect(shouldFlattenSelectionColor(archUids, null)).toBe(true);
  });
});
