import { describe, expect, it } from "vitest";
import { sortByNewest } from "./repository";

describe("S1247 赛道列表排序容忍损坏容器", () => {
  it("非数组容器返回空列表而不抛 TypeError", () => {
    for (const bad of [null, undefined, 42, "bad", { length: 2 }, { 0: {} }] as never[]) {
      expect(() => sortByNewest(bad)).not.toThrow();
      expect(sortByNewest(bad)).toEqual([]);
    }
  });

  it("正常列表排序不受影响", () => {
    const items = [
      { id: "a", name: "a", updatedAt: "2026-12-01T00:00:00Z" },
      { id: "b", name: "b", updatedAt: "2026-12-03T00:00:00Z" },
    ];
    expect(sortByNewest(items).map((item) => item.id)).toEqual(["b", "a"]);
  });
});
