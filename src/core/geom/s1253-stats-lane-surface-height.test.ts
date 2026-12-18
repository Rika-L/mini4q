import { describe, expect, it } from "vitest";
import { getPieceDef } from "../catalog";
import { buildLayout, computeTrackStats } from "./layout";
import { createTrack } from "../model/factory";
import { samplePiece, originPose } from "./sample";

describe("S1253 最高点统计包含车道面", () => {
  it("彩虹换道器的车道面峰值计入 stats.maxHeight", () => {
    const track = {
      ...createTrack(),
      pieces: [{ uid: "rainbow", defId: "rainbow-changer", turn: 0, flip: false }],
    };
    const layout = buildLayout(track);
    const samples = samplePiece(getPieceDef("rainbow-changer")!, originPose(), false, layout.trackWidth);
    const surfacePeak = Math.max(...(samples.surfaces ?? []).flatMap((surface) =>
      [...surface.centerline, ...surface.left, ...surface.right].map((point) => point.z)));
    expect(surfacePeak).toBeGreaterThan(0);
    expect(layout.stats.maxHeight).toBeGreaterThan(0);
    expect(layout.stats.maxHeight).toBeCloseTo(Math.round(surfacePeak * 100) / 100, 5);
  });

  it("损坏的车道面数据不污染最高点", () => {
    const track = {
      ...createTrack(),
      pieces: [{ uid: "rainbow", defId: "rainbow-changer", turn: 0, flip: false }],
    };
    const layout = buildLayout(track);
    const row = layout.pieces[0]!;
    row.samples.surfaces = [
      { lane: 0, centerline: [{ x: 0, y: 0, z: Number.NaN, roll: 0, heading: 0, t: 0 }], left: [], right: [], outline: [] },
      { lane: 1, centerline: [{ x: 0, y: 0, z: Number.POSITIVE_INFINITY, roll: 0, heading: 0, t: 0 }], left: [], right: [], outline: [] },
    ] as never;
    const stats = computeTrackStats(track, layout.pieces, layout.trackWidth);
    expect(Number.isFinite(stats.maxHeight)).toBe(true);
    expect(stats.maxHeight).toBe(0);
  });
});
