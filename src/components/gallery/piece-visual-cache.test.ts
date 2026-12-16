import { describe, expect, it } from "vitest";
import { cachedPieceVisual } from "./piece-visual-cache";

describe("cachedPieceVisual", () => {
  it("保留有限视觉对象并跳过损坏缓存项", () => {
    const good = { id: "good" } as never;
    expect(cachedPieceVisual(new Map([["a", good]]) as never, "a", () => null)).toBe(good);
    expect(cachedPieceVisual(new Map([["a", null]]) as never, "a", () => good)).toBe(good);
    expect(cachedPieceVisual(new Map([["a", 42]]) as never, "a", () => good)).toBe(good);
  });

  it("缓存容器损坏时直接创建，并把返回值约束为视觉对象或 null", () => {
    for (const cache of [null, undefined, 42, {}, "cache"]) {
      expect(cachedPieceVisual(cache as never, "a", () => ({ id: "created" } as never))).toEqual({ id: "created" });
    }
    expect(cachedPieceVisual(new Map(), "a", () => Number.NaN as never)).toBeNull();
  });
});
