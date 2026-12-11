import { describe, expect, it } from "vitest";
import { getPieceDef } from "../catalog";
import { buildLayout } from "../geom/layout";
import { findMisalignments } from "../geom/auto-align";
import { analyzeTrack } from "../geom/validate";
import { createPiece, createTrack } from "../model/factory";
import type { Track } from "../model/types";

function withPieces(...ids: string[]): Track {
  const base = createTrack({ now: new Date("2026-12-08T00:00:00Z") });
  return { ...base, pieces: ids.map((id, index) => createPiece(id, { uid: `piece-${index}` })) };
}

function addStartAt(track: Track, index: number, x: number, y: number, heading = 0): Track {
  const pieces = [...track.pieces];
  pieces.splice(index, 0, createPiece("start", { uid: "extra-start", free: { x, y, heading } }));
  return { ...track, pieces };
}

describe("多起点赛道算法", () => {
  it("多个起点不会互相报闭合错误", () => {
    const track = withPieces("start", "start-120", "curve-90");
    const issues = analyzeTrack(track, getPieceDef).issues;
    expect(issues.filter((issue) => issue.code === "not-closed")).toHaveLength(1);
  });

  it("所有起点都作为自动对齐锚点", () => {
    const base = withPieces("start", "curve-90");
    const layout = addStartAt(base, 0, 500, 500);
    const built = buildLayout(layout);
    const targets = findMisalignments(built).map((item) => item.uid);
    // 两个起点的入口都不应被当成需要移动的对象
    expect(targets).not.toContain("piece-0");
    expect(targets).not.toContain("extra-start");
  });
});
