import { describe, expect, it } from "vitest";
import { analyzeTrack } from "@/core/geom";
import { createPiece, createTrack } from "@/core/model/factory";
import { computeSelectionStats } from "./selection-stats";

function layout() {
  return analyzeTrack({ ...createTrack(), pieces: [createPiece("start"), createPiece("straight-full")] }).layout;
}

describe("多选统计", () => {
  it("汇总类别、难点、最高点与圈长", () => {
    const result = computeSelectionStats(layout(), [0, 1]);
    expect(result.categories.size).toBeGreaterThan(0);
    expect(result.totalLap).toBeGreaterThan(0);
    expect(Number.isFinite(result.maxHeight)).toBe(true);
  });

  it("非有限圈长与高度不污染统计", () => {
    const target = layout();
    const def = target.pieces[1]!.def!;
    target.pieces[1]!.def = { ...def, lapLength: Number.NaN };
    target.pieces[1]!.entry.z = Number.POSITIVE_INFINITY;
    target.pieces[1]!.samples.centerline[0]!.z = Number.NaN;
    const result = computeSelectionStats(target, [0, 1]);
    expect(Number.isFinite(result.totalLap)).toBe(true);
    expect(Number.isFinite(result.maxHeight)).toBe(true);
  });
});
