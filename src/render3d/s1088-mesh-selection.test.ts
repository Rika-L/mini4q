import { describe, expect, it } from "vitest";
import type { TrackFaces } from "./geometry";
import { buildTrackMesh } from "./geometry";

const faces = {
  faces: [{
    type: "road",
    pieceUid: "a",
    color: "#ffffff",
    points: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]],
  }],
  labels: [],
  archUids: new Set<string>(),
  bounds: { minX: 0, maxX: 1, minZ: 0, maxZ: 1, maxY: 0 },
} as TrackFaces;

describe("S1088 buildTrackMesh selection list", () => {
  it("ignores non-string uids in the extra selection list", () => {
    const unselected = buildTrackMesh(faces, null);
    for (const bad of [[null], [undefined], [42]]) {
      expect(() => buildTrackMesh(faces, null, bad as never)).not.toThrow();
      expect(buildTrackMesh(faces, null, bad as never).selected).toBe(unselected.selected);
    }
    const withValid = buildTrackMesh(faces, null, ["a", null, undefined, 42] as never);
    expect(withValid.selected).not.toBeNull();
    expect(withValid.selected).toEqual(buildTrackMesh(faces, null, ["a"]).selected);
  });
});
