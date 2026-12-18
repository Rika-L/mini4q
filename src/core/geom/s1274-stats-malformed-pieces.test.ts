import { describe, expect, it } from "vitest";
import { getPieceDef } from "../catalog";
import { createPiece, createTrack } from "../model/factory";
import { buildLayout, computeTrackStats, TRACK_WIDTH } from "./layout";

describe("S1274 赛道统计容忍损坏模块与目录数据", () => {
  it("模块数组缺失时统计回退到空赛道", () => {
    const track = { ...createTrack(), pieces: null };
    const layout = buildLayout(track as never);
    const stats = computeTrackStats(track as never, layout.pieces, TRACK_WIDTH[5]);

    expect(stats.pieceCount).toBe(0);
    expect(stats.totalLength).toBe(0);
    expect(Number.isFinite(stats.footprint.w)).toBe(true);
    expect(Number.isFinite(stats.footprint.h)).toBe(true);
  });

  it("损坏的目录项与空模块项不污染统计", () => {
    const track = {
      ...createTrack(),
      pieces: [createPiece("start"), createPiece("bad")],
    };
    const def = getPieceDef("start")!;
    const badDef = { ...def, length: "bad", lapLength: {}, challenge: true };
    const lookup = (id: string) => id === "bad" ? badDef as never : getPieceDef(id);
    const layout = buildLayout(track, lookup);
    layout.pieces[1] = null as never;

    const stats = computeTrackStats(track, layout.pieces, layout.trackWidth);
    expect(stats.pieceCount).toBe(2);
    expect(stats.totalLength).toBeCloseTo(def.lapLength, 2);
    expect(stats.centerlineLength).toBeCloseTo(def.length, 2);
    expect(Number.isFinite(stats.maxHeight)).toBe(true);
    expect(Number.isFinite(stats.footprint.w)).toBe(true);
    expect(Number.isFinite(stats.footprint.h)).toBe(true);
  });
});
