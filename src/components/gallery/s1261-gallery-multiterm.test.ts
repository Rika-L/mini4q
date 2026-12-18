import { describe, expect, it } from "vitest";
import { getCatalog } from "@/core/catalog";
import { countGalleryFilters, filterGalleryDefs, gallerySearchIndex } from "./gallery-filter";

const defs = getCatalog(5);
const index = gallerySearchIndex(defs);

describe("图鉴多关键词搜索", () => {
  it("空格分隔的词按且匹配，筛选与计数保持一致", () => {
    const straight = defs.find((def) => def.category === "straight" && def.height.kind !== "flat");
    if (!straight) return;
    const needle = `straight ${straight.id}`;
    const shown = filterGalleryDefs(defs, "all", needle, index);
    const counts = countGalleryFilters(defs, needle, index);
    expect(shown.map((def) => def.id)).toEqual([straight.id]);
    expect(counts.all).toBe(shown.length);
    expect(counts.straight).toBe(shown.length);
  });

  it("不匹配全部关键词时无结果", () => {
    expect(filterGalleryDefs(defs, "all", "corner straight", index)).toEqual([]);
  });

  it("单词与损坏查询保持原有行为", () => {
    expect(filterGalleryDefs(defs, "all", defs[0]!.id, index).map((def) => def.id)).toContain(defs[0]!.id);
    expect(filterGalleryDefs(defs, "all", "  ", index)).toHaveLength(defs.length);
    for (const bad of [null, undefined, 42]) {
      expect(filterGalleryDefs(defs, "all", bad as never, index)).toHaveLength(defs.length);
    }
  });
});
