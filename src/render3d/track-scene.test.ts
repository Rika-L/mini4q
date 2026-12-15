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

  it("损坏的拱形集合按空集合处理，不让高亮判断抛错", () => {
    for (const bad of [null, undefined, 42, "arch"]) {
      expect(() => shouldFlattenSelectionColor(bad as never, "normal", ["arch"])).not.toThrow();
      expect(shouldFlattenSelectionColor(bad as never, "normal", ["arch"])).toBe(true);
    }
  });

  it("损坏的多选容器按空列表处理，不逐字符误判拱形模块", () => {
    const archUids = new Set(["a"]);
    for (const bad of [null, 42, {}, "arch"]) {
      expect(() => shouldFlattenSelectionColor(archUids, "normal", bad as never)).not.toThrow();
      expect(shouldFlattenSelectionColor(archUids, "normal", bad as never)).toBe(true);
    }
  });
});
