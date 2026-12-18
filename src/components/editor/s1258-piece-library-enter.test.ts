import { describe, expect, it } from "vitest";
import { getCatalog } from "@/core/catalog";
import { groupPiecesByCategory, pieceSearchIndex } from "./piece-library-filter";
import { uniquePieceMatch } from "./piece-library-enter";

const defs = getCatalog(5);
const index = pieceSearchIndex(defs);

describe("uniquePieceMatch", () => {
  it("唯一命中时返回该零件，可安全用回车添加", () => {
    // 找一个 id 在目录里唯一的零件（部分通用 id 会作为其它零件的关键词命中）。
    const sample = defs.find((def) => groupPiecesByCategory(defs, def.id, index).reduce((sum, group) => sum + group.pieces.length, 0) === 1)!;
    expect(sample).toBeDefined();
    const groups = groupPiecesByCategory(defs, sample.id, index);
    expect(uniquePieceMatch(groups)?.id).toBe(sample.id);
  });

  it("多命中或空结果时不返回，避免回车添加隐含的第一项", () => {
    expect(uniquePieceMatch(groupPiecesByCategory(defs, "corner", index))).toBeNull();
    expect(uniquePieceMatch(groupPiecesByCategory(defs, "不存在的零件", index))).toBeNull();
    // 同一零件可能同时出现在多个损坏分组；重复命中同样视为不明确。
    const dup = defs[0]!;
    expect(uniquePieceMatch([{ category: "straight", label: "直道", pieces: [dup] }, { category: "corner", label: "弯道", pieces: [dup] }])).toBeNull();
  });

  it("损坏分组与空项不抛错", () => {
    for (const bad of [null, undefined, 42, {}, [{ pieces: null }, { pieces: [null, 42] }]]) {
      expect(() => uniquePieceMatch(bad as never)).not.toThrow();
      expect(uniquePieceMatch(bad as never)).toBeNull();
    }
  });
});
