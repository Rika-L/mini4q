import { describe, expect, it } from "vitest";
import type { Face } from "./geometry";
import { sortFaces } from "./isometric";

function face(depth: number): Face {
  return {
    type: "road",
    color: "#fff",
    pieceUid: "extreme",
    points: [
      [depth, depth, depth],
      [depth, depth, depth],
      [depth, depth, depth],
      [depth, depth, depth],
    ],
  };
}

describe("S1210 extreme face depth sorting", () => {
  it("keeps far-before-near order when finite depths overflow accumulation", () => {
    const near = face(Number.MAX_VALUE / 2);
    const far = face(-Number.MAX_VALUE / 2);

    expect(sortFaces([near, far])).toEqual([1, 0]);
    expect(sortFaces([far, near])).toEqual([0, 1]);
  });

  it("keeps ordinary face sorting unchanged", () => {
    const near = face(1);
    const far = face(-1);
    expect(sortFaces([near, far])).toEqual([1, 0]);
  });
});
