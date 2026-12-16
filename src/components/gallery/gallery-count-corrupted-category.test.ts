import { describe, expect, it } from "vitest";
import { getCatalog } from "@/core/catalog";
import { countGalleryFilters, filterGalleryDefs, gallerySearchIndex } from "./gallery-filter";

describe("gallery filter corrupted category", () => {
  it("a piece whose category is 'all' is never double-counted", () => {
    const base = getCatalog(5)[0]!;
    const defs = [{ ...base, id: "corrupt-all", category: "all" }] as never;
    const index = gallerySearchIndex(defs);
    const counts = countGalleryFilters(defs, "", index);
    expect(counts.all).toBe(0);
    expect(counts.all).toBe(counts.straight + counts.corner + counts.challenge);
  });

  it("a null catalog entry does not crash search-index construction", () => {
    const base = getCatalog(5)[0]!;
    for (const bad of [null, undefined]) {
      const defs = [bad, base] as never;
      let index: Map<string, string> | undefined;
      expect(() => { index = gallerySearchIndex(defs); }).not.toThrow();
      expect(index!.size).toBe(1);
      expect(index!.get(base.id)).toContain(base.name.toLocaleLowerCase());
      expect(countGalleryFilters(defs, "", index!)).toEqual({
        all: 1,
        straight: base.category === "straight" ? 1 : 0,
        corner: base.category === "corner" ? 1 : 0,
        challenge: base.category === "challenge" ? 1 : 0,
      });
      expect(filterGalleryDefs(defs, "all", "", index!)).toEqual([base]);
    }
  });
});
