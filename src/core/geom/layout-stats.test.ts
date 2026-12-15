import { describe, expect, it } from "vitest";
import { getPieceDef } from "../catalog";
import { createPiece, createTrack } from "../model/factory";
import { buildLayout } from "./layout";

describe("布局统计非法长度", () => {
  it("跳过非有限圈长与中心线长度，统计仍为有限值", () => {
    const track = { ...createTrack(), pieces: [createPiece("start")] };
    const def = getPieceDef("start")!;
    const badDef = { ...def, lapLength: Number.NaN, length: Number.POSITIVE_INFINITY };
    const layout = buildLayout(track, (id) => (id === "start" ? badDef : getPieceDef(id)));
    expect(Number.isFinite(layout.stats.totalLength)).toBe(true);
    expect(Number.isFinite(layout.stats.centerlineLength)).toBe(true);
  });

  it("正常目录长度照常累计", () => {
    const track = { ...createTrack(), pieces: [createPiece("start")] };
    const layout = buildLayout(track);
    expect(layout.stats.totalLength).toBeCloseTo(getPieceDef("start")!.lapLength, 2);
  });

  it("高度剖面含非有限采样点时最高点仍为有限值", () => {
    const track = { ...createTrack(), pieces: [createPiece("start")] };
    const def = getPieceDef("start")!;
    const badDef = {
      ...def,
      height: { kind: "profile" as const, samples: [0, Number.POSITIVE_INFINITY, 0, 120] },
    };
    const layout = buildLayout(track, (id) => (id === "start" ? badDef : getPieceDef(id)));
    expect(Number.isFinite(layout.stats.maxHeight)).toBe(true);
    expect(layout.stats.maxHeight).toBe(120);
  });
});
