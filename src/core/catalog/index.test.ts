import { describe, expect, it } from "vitest";
import { FIVE_LANE_PIECES } from "./five-lane";
import { getCatalog, getPieceDef, getQuickPieces, isKnownPiece, isStartPiece } from ".";

describe("零件目录", () => {
  it("getCatalog 返回副本，修改不影响目录", () => {
    const first = getCatalog(5);
    expect(first).toHaveLength(FIVE_LANE_PIECES.length);
    first.pop();
    expect(getCatalog(5)).toHaveLength(FIVE_LANE_PIECES.length);
    expect(getCatalog(3)).toEqual([]);
  });

  it("按 id 查找与判定起点/已知零件", () => {
    const sample = FIVE_LANE_PIECES[0]!;
    expect(getPieceDef(sample.id)).toBe(sample);
    expect(getPieceDef("不存在的零件")).toBeUndefined();
    expect(isKnownPiece(sample.id)).toBe(true);
    expect(isKnownPiece("不存在的零件")).toBe(false);
    expect(isStartPiece("start")).toBe(true);
    expect(isStartPiece("start-120")).toBe(true);
    expect(isStartPiece("straight-full")).toBe(false);
  });

  it("快捷栏只含标记为 quick 的零件，返回副本", () => {
    const quick = getQuickPieces(5);
    expect(quick.length).toBeGreaterThan(0);
    expect(quick.every((def) => def.quick)).toBe(true);
    quick.pop();
    expect(getQuickPieces(5).length).toBeGreaterThan(quick.length);
  });
});
