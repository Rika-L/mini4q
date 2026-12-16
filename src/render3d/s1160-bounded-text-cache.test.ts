import { describe, expect, it } from "vitest";
import { cachedByText } from "./visual-scene";

describe("S1160 bounded text cache", () => {
  it("evicts the oldest entry at the limit while preserving cached hits", () => {
    const cache = new Map<string, number>();
    let created = 0;
    const load = (text: string) => cachedByText(cache, text, () => ++created, 3);

    expect(load("a")).toBe(1);
    expect(load("b")).toBe(2);
    expect(load("a")).toBe(1);
    expect(load("c")).toBe(3);
    expect(load("d")).toBe(4);
    expect(cache.size).toBe(3);
    expect(cache.has("a")).toBe(false);
    expect(cache.has("b")).toBe(true);
    expect(load("b")).toBe(2);
    expect(created).toBe(4);
  });
});
