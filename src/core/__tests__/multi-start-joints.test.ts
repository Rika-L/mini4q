import { describe, expect, it } from "vitest";
import { getPieceDef } from "../catalog";
import { analyzeTrack } from "../geom/validate";
import { createPiece, createTrack } from "../model/factory";
import type { Track } from "../model/types";

const now = new Date("2026-12-08T00:00:00Z");
function rect(): Track {
  const ids = ["start","straight-full","straight-full","corner-90","straight-full","straight-full","corner-90","straight-full","straight-full","corner-90","straight-full","straight-full","corner-90"];
  return { ...createTrack({ now }), pieces: ids.map((id, i) => createPiece(id, { uid: `p-${i}` })) };
}

describe("多起点赛道校验", () => {
  it("额外起点不会因为入口悬空误报接缝警告", () => {
    const base = rect();
    const pieces = [...base.pieces, createPiece("start", { uid: "extra-start", free: { x: 500, y: 500, heading: 0 } })];
    const { layout, issues } = analyzeTrack({ ...base, pieces }, getPieceDef);
    expect(layout.closure.closed).toBe(true);
    expect(issues.filter((issue) => issue.code === "joint-gap")).toEqual([]);
  });

  it("额外的非起点模块入口悬空仍然报告接缝警告", () => {
    const base = rect();
    const pieces = [...base.pieces, createPiece("straight-full", { uid: "loose", free: { x: 500, y: 500, heading: 0 } })];
    const { issues } = analyzeTrack({ ...base, pieces }, getPieceDef);
    expect(issues.some((issue) => issue.code === "joint-gap" && issue.pieceIndex === 13)).toBe(true);
  });
});