import { describe, expect, it } from "vitest";
import { cachedByText } from "./visual-scene";

describe("S1193 bounded text cache limits", () => {
  it("does not retain entries when the limit is zero or negative", () => {
    for (const limit of [0, -1, Number.NaN]) {
      const cache = new Map<string, number>();
      let created = 0;
      const load = (text: string) => cachedByText(cache, text, () => ++created, limit);
      expect(load("a")).toBe(1);
      expect(load("a")).toBe(2);
      expect(created).toBe(2);
      expect(cache.size).toBe(0);
    }
  });

  it("keeps the existing bounded behavior for positive limits", () => {
    const cache = new Map<string, number>();
    let created = 0;
    const load = (text: string) => cachedByText(cache, text, () => ++created, 1);
    expect(load("a")).toBe(1);
    expect(load("a")).toBe(1);
    expect(load("b")).toBe(2);
    expect(cache.size).toBe(1);
  });
});
