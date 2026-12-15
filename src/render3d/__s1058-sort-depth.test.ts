import { describe, expect, it } from "vitest";
import type { Face } from "./geometry";
import { sortFaces } from "./isometric";

function flatFaceAt(x: number): Face {
  return {
    type: "road",
    color: "#ffffff",
    pieceUid: "p",
    points: [
      [x, 0, 0],
      [x, 0, 0],
      [x, 0, 0],
      [x, 0, 0],
    ],
  };
}

describe("sortFaces ignores non-finite vertices when averaging depth", () => {
  it("does not pull a malformed face toward the camera", () => {
    const far = flatFaceAt(1);
    const bad = Number.NaN;
    const malformed: Face = {
      ...flatFaceAt(2),
      points: [[2, 0, 0], [bad, bad, bad], [bad, bad, bad], [bad, bad, bad]],
    };
    expect(sortFaces([far, malformed])).toEqual([0, 1]);
  });
});
