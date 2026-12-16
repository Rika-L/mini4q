import { describe, expect, it } from "vitest";
import { getCatalog } from "@/core/catalog";
import { heightLabel, rollLabel } from "@/lib/piece-format";
import { groupPiecesByCategory, pieceSearchIndex } from "./piece-library-filter";

const defs = getCatalog(5);
const index = pieceSearchIndex(defs);

describe("piece library filter", () => {
  it("空查询按固定分类顺序平铺全部零件", () => {
    const groups = groupPiecesByCategory(defs, "  ", index);
    expect(groups.map((group) => group.category)).toEqual(["straight", "corner", "challenge"]);
    expect(groups.reduce((sum, group) => sum + group.pieces.length, 0)).toBe(defs.length);
  });

  it("名称与 id 搜索", () => {
    const sample = defs[0]!;
    const found = groupPiecesByCategory(defs, sample.id, index).flatMap((group) => group.pieces);
    expect(found.map((def) => def.id)).toContain(sample.id);
  });

  it("类别与家族关键词搜索", () => {
    const corners = groupPiecesByCategory(defs, "corner", index).flatMap((group) => group.pieces);
    expect(corners.length).toBeGreaterThan(0);
    expect(corners.some((def) => def.category === "corner")).toBe(true);
    const straight = defs.find((def) => def.category === "straight" && !def.name.includes("弯"));
    if (straight) expect(corners.every((def) => def.id !== straight.id)).toBe(true);
    const featured = defs.find((def) => def.height.kind !== "flat");
    expect(featured).toBeDefined();
    if (!featured) return;
    const found = groupPiecesByCategory(defs, heightLabel(featured), index).flatMap((group) => group.pieces);
    expect(found.map((def) => def.id)).toContain(featured.id);
  });

  it("支持按提示文案里的横坡特征搜索", () => {
    const banked = defs.find((def) => def.roll !== undefined);
    expect(banked).toBeDefined();
    if (!banked) return;
    const label = rollLabel(banked);
    expect(label).toBeTruthy();
    if (!label) return;
    const found = groupPiecesByCategory(defs, label, index).flatMap((group) => group.pieces);
    expect(found.map((def) => def.id)).toContain(banked.id);
  });

  it("损坏的搜索索引被忽略，不中断整个零件库", () => {
    const damagedIndex = new Map<string, string>([
      [defs[0]!.id, 42 as never],
      [defs[1]!.id, "valid search text"],
    ]);
    const subset = defs.slice(0, 2);
    expect(() => groupPiecesByCategory(subset, "search", damagedIndex)).not.toThrow();
    const found = groupPiecesByCategory(subset, "search", damagedIndex).flatMap((group) => group.pieces);
    expect(found.map((def) => def.id)).toEqual([defs[1]!.id]);
  });

  it("损坏的搜索词按空查询处理，不让零件库崩溃", () => {
    for (const bad of [null, undefined, 42, {}, { trim: 1 }]) {
      expect(() => groupPiecesByCategory(defs, bad as never, index)).not.toThrow();
      const groups = groupPiecesByCategory(defs, bad as never, index);
      expect(groups.flatMap((group) => group.pieces)).toHaveLength(defs.length);
    }
  });

  it("损坏的空项被忽略，不中断零件库分组", () => {
    const valid = defs[0]!;
    const damaged = [null, undefined, 42, valid] as never;
    const index = pieceSearchIndex([valid]);
    expect(() => groupPiecesByCategory(damaged, "", index)).not.toThrow();
    expect(() => groupPiecesByCategory(damaged, valid.name, index)).not.toThrow();
    const groups = groupPiecesByCategory(damaged, "", index);
    expect(groups.flatMap((group) => group.pieces)).toEqual([valid]);
  });

  it("损坏的零件目录不抛错，仍能建立可用搜索索引", () => {
    const valid = defs[0]!;
    for (const damaged of [null, undefined, 42, "bad"]) {
      let index: Map<string, string> | undefined;
      expect(() => { index = pieceSearchIndex(damaged as never); }).not.toThrow();
      expect(index!.size).toBe(0);
      expect(groupPiecesByCategory(damaged as never, "", index!)).toEqual([]);
    }
    const mixed = [null, 42, valid] as never;
    const partial = pieceSearchIndex(mixed);
    expect(partial.size).toBe(1);
    expect(partial.get(valid.id)).toContain(valid.name.toLocaleLowerCase());
  });

  it("零件 id 损坏时不写入 undefined 幽灵索引", () => {
    const valid = defs[0]!;
    const damaged = [null, { name: "坏零件" }, valid] as never;
    const partial = pieceSearchIndex(damaged);
    expect(partial.size).toBe(1);
    expect(Array.from(partial.keys()).every((key) => typeof key === "string" && key.length > 0)).toBe(true);
    expect(partial.get(valid.id)).toContain(valid.name.toLocaleLowerCase());
  });
});
