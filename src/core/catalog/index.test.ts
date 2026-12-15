import { describe, expect, it } from "vitest";
import { FIVE_LANE_PIECES } from "./five-lane";
import { getCatalog, getPieceDef, getQuickPieces, isKnownPiece, isStartPiece } from ".";
import type { RailCount } from "../model/types";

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

  it("returns empty arrays for unsupported rail counts", () => {
    const invalidRails = [4, 0, Number.NaN, "__proto__", "constructor"] as unknown as RailCount[];
    for (const rails of invalidRails) {
      expect(getCatalog(rails)).toEqual([]);
      expect(getQuickPieces(rails)).toEqual([]);
    }
  });

  it("目录与快捷栏的嵌套字段也是副本，修改不污染全局定义", () => {
    const catalog = getCatalog(5);
    const start = catalog.find((def) => def.id === "start")!;
    start.name = "被改名";
    start.size.w = -1;
    expect(getPieceDef("start")!.name).not.toBe("被改名");
    expect(getPieceDef("start")!.size.w).not.toBe(-1);

    const profiled = catalog.find((def) => def.height.kind === "profile");
    if (profiled && profiled.height.kind === "profile") {
      profiled.height.samples[0] = 999;
      const original = getPieceDef(profiled.id)!;
      expect(original.height.kind === "profile" && original.height.samples[0]).not.toBe(999);
    }

    const bank = catalog.find((def) => typeof def.roll === "object" && def.roll !== undefined);
    if (bank && bank.roll && typeof bank.roll === "object") {
      bank.roll.from = 999;
      const original = getPieceDef(bank.id)!;
      expect(original.roll && typeof original.roll === "object" && original.roll.from).not.toBe(999);
    }

    const quick = getQuickPieces(5);
    const quickStart = quick.find((def) => def.id === "start")!;
    if (quickStart.path.kind === "line") quickStart.path.length = -1;
    const originalPath = getPieceDef("start")!.path;
    expect(originalPath.kind === "line" && originalPath.length).not.toBe(-1);
  });
});
