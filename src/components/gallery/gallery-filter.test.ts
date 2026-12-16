import { describe, expect, it } from "vitest";
import { getCatalog } from "@/core/catalog";
import { heightLabel, rollLabel } from "@/lib/piece-format";
import { countGalleryFilters, filterGalleryDefs, gallerySearchIndex, reconcileGalleryFilter } from "./gallery-filter";

const defs = getCatalog(5);
const index = gallerySearchIndex(defs);

describe("gallery filter", () => {
  it("搜索结果不含当前分类时回到全部，避免徽标有数量但列表为空", () => {
    const subset = defs.filter((def) => def.category === "straight");
    const index = gallerySearchIndex(subset);
    const counts = countGalleryFilters(subset, "", index);
    expect(reconcileGalleryFilter("corner", counts)).toBe("all");
    expect(reconcileGalleryFilter("straight", counts)).toBe("straight");
    expect(reconcileGalleryFilter("all", counts)).toBe("all");
  });

  it("空搜索词保留全部，类别筛选生效", () => {
    expect(filterGalleryDefs(defs, "all", "  ", index)).toHaveLength(defs.length);
    const corners = filterGalleryDefs(defs, "corner", "", index);
    expect(corners.length).toBeGreaterThan(0);
    expect(corners.every((def) => def.category === "corner")).toBe(true);
  });

  it("按名称、id 与家族搜索", () => {
    const sample = defs[0]!;
    expect(filterGalleryDefs(defs, "all", sample.id, index).map((def) => def.id)).toContain(sample.id);
    expect(filterGalleryDefs(defs, "all", sample.name, index).map((def) => def.id)).toContain(sample.id);
  });

  it("支持类别中文与英文关键词", () => {
    expect(filterGalleryDefs(defs, "all", "弯道", index).length).toBeGreaterThan(0);
    expect(filterGalleryDefs(defs, "all", "corner", index).length).toBeGreaterThan(0);
  });

  it("支持按高度特征搜索", () => {
    const featured = defs.find((def) => def.height.kind !== "flat");
    expect(featured).toBeDefined();
    if (!featured) return;
    const found = filterGalleryDefs(defs, "all", heightLabel(featured), index).map((def) => def.id);
    expect(found).toContain(featured.id);
  });

  it("支持按卡片上显示的横坡特征搜索", () => {
    const banked = defs.find((def) => def.roll !== undefined);
    expect(banked).toBeDefined();
    if (!banked) return;
    const label = rollLabel(banked);
    expect(label).toBeTruthy();
    if (!label) return;
    const found = filterGalleryDefs(defs, "all", label, index).map((def) => def.id);
    expect(found).toContain(banked.id);
  });

  it("组合类别与搜索词，无结果返回空数组", () => {
    const sample = defs.find((def) => def.category === "straight")!;
    expect(filterGalleryDefs(defs, "straight", sample.name, index)).toContain(sample);
    expect(filterGalleryDefs(defs, "corner", sample.name, index)).toEqual([]);
  });

  it("分类计数跟随搜索词，与筛选结果数一致", () => {
    expect(countGalleryFilters(defs, "", index).all).toBe(defs.length);
    for (const needle of ["弯道", "corner", "波浪", "不存在的零件"]) {
      const counts = countGalleryFilters(defs, needle, index);
      expect(counts.all).toBe(counts.straight + counts.corner + counts.challenge);
      for (const category of ["all", "straight", "corner", "challenge"] as const) {
        expect(filterGalleryDefs(defs, category, needle, index)).toHaveLength(counts[category]);
      }
    }
  });

  it("损坏数据里的原型链类别不计入统计", () => {
    const broken = [{ ...defs[0]!, id: "broken", category: "constructor" }] as never;
    const counts = countGalleryFilters(broken, "", new Map([["broken", "broken"]]));
    expect(counts.all).toBe(0);
  });

  it("unknown categories are not displayed in the all gallery filter", () => {
    const valid = defs.find((def) => def.category === "straight")!;
    const broken = { ...valid, id: "broken", category: "constructor" } as never;
    const localIndex = new Map([
      [valid.id, valid.id],
      ["broken", "broken"],
    ]);
    const shown = filterGalleryDefs([valid, broken], "all", "", localIndex);
    expect(shown.map((def) => def.id)).toEqual([valid.id]);
  });

  it("非字符串搜索索引被忽略，不中断图鉴筛选与计数", () => {
    const subset = defs.slice(0, 2);
    const damaged = new Map<string, string>([
      [subset[0]!.id, 42 as never],
      [subset[1]!.id, "valid search text"],
    ]);
    expect(() => filterGalleryDefs(subset, "all", "search", damaged)).not.toThrow();
    expect(() => countGalleryFilters(subset, "search", damaged)).not.toThrow();
    expect(filterGalleryDefs(subset, "all", "search", damaged).map((def) => def.id)).toEqual([subset[1]!.id]);
    expect(countGalleryFilters(subset, "search", damaged).all).toBe(1);
  });

  it("ignores a corrupted search-index container without throwing", () => {
    for (const damaged of [null, undefined, 42, "index", {}]) {
      expect(() => filterGalleryDefs(defs, "all", "corner", damaged as never)).not.toThrow();
      expect(() => countGalleryFilters(defs, "corner", damaged as never)).not.toThrow();
      expect(filterGalleryDefs(defs, "all", "corner", damaged as never)).toEqual([]);
      expect(countGalleryFilters(defs, "corner", damaged as never).all).toBe(0);
    }
  });

  it("损坏的空项被忽略，不中断图鉴筛选与计数", () => {
    const valid = defs[0]!;
    const damaged = [null, undefined, 42, valid] as never;
    const index = gallerySearchIndex([valid]);
    expect(() => filterGalleryDefs(damaged, "all", "", index)).not.toThrow();
    expect(() => countGalleryFilters(damaged, "", index)).not.toThrow();
    expect(() => filterGalleryDefs(damaged, "all", valid.name, index)).not.toThrow();
    expect(filterGalleryDefs(damaged, "all", "", index)).toEqual([valid]);
    expect(countGalleryFilters(damaged, "", index).all).toBe(1);
  });

  it("损坏的搜索词按空查询处理，不中断图鉴筛选与计数", () => {
    for (const bad of [null, undefined, 42, {}, { trim: 1 }]) {
      expect(() => filterGalleryDefs(defs, "all", bad as never, index)).not.toThrow();
      expect(() => countGalleryFilters(defs, bad as never, index)).not.toThrow();
      expect(filterGalleryDefs(defs, "all", bad as never, index)).toEqual(defs);
      expect(countGalleryFilters(defs, bad as never, index).all).toBe(defs.length);
    }
  });

  it("损坏的零件目录容器按空列表处理，不中断图鉴搜索与计数", () => {
    for (const bad of [null, undefined, 42, "catalog"]) {
      expect(() => gallerySearchIndex(bad as never)).not.toThrow();
      expect(() => filterGalleryDefs(bad as never, "all", "", index)).not.toThrow();
      expect(() => countGalleryFilters(bad as never, "", index)).not.toThrow();
      expect(gallerySearchIndex(bad as never)).toEqual(new Map());
      expect(filterGalleryDefs(bad as never, "all", "", index)).toEqual([]);
      expect(countGalleryFilters(bad as never, "", index).all).toBe(0);
    }
  });
});
