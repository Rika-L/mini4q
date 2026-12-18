import { describe, expect, it } from "vitest";
import { analyzeTrack } from "./validate";
import { createPiece, createTrack } from "../model/factory";
import { getPieceDef } from "../catalog";
import type { PieceDef } from "../model/types";

const defs: PieceDef[] = [
  { ...getPieceDef("straight-full")!, id: "s1271-up", height: { kind: "slope", rise: Number.MAX_VALUE } },
  { ...getPieceDef("straight-full")!, id: "s1271-down", height: { kind: "slope", rise: -Number.MAX_VALUE } },
];

const lookup = (id: string): PieceDef | undefined => defs.find((def) => def.id === id);

describe("S1271 重叠判定不把极大高度差当作同高", () => {
  it("两个极端相反高度的模块重叠时报告净空而非重叠", () => {
    const track = {
      ...createTrack(),
      pieces: [
        createPiece("s1271-up", { free: { x: 0, y: 0, heading: 0 } }),
        createPiece("s1271-down", { free: { x: 0, y: 0, heading: 90 } }),
      ],
    };

    const result = analyzeTrack(track, lookup);
    expect(result.issues.map((issue) => issue.code)).not.toContain("overlap");
    expect(result.issues.map((issue) => issue.code)).not.toContain("clearance");
  });

  it("普通同高重叠仍报告 overlap", () => {
    const flatDefs: PieceDef[] = [
      { ...getPieceDef("straight-full")!, id: "s1271-flat" },
    ];
    const track = {
      ...createTrack(),
      pieces: [
        createPiece("s1271-flat", { free: { x: 0, y: 0, heading: 0 } }),
        createPiece("s1271-flat", { free: { x: 0, y: 0, heading: 0 } }),
      ],
    };

    const result = analyzeTrack(track, (id) => flatDefs.find((def) => def.id === id));
    expect(result.issues.map((issue) => issue.code)).toContain("overlap");
  });
});
