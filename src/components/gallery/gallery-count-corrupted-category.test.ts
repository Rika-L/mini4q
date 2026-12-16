import { describe, expect, it } from "vitest";
import { getCatalog } from "@/core/catalog";
import { countGalleryFilters, gallerySearchIndex } from "./gallery-filter";

describe("gallery filter corrupted category", () => {
  it("a piece whose category is 'all' is never double-counted", () => {
    const base = getCatalog(5)[0]!;
    const defs = [{ ...base, id: "corrupt-all", category: "all" }] as never;
    const index = gallerySearchIndex(defs);
    const counts = countGalleryFilters(defs, "", index);
    expect(counts.all).toBe(0);
    expect(counts.all).toBe(counts.straight + counts.corner + counts.challenge);
  });
});
