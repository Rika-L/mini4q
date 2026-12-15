import { describe, expect, it } from "vitest";
import { buildTrackMesh, type TrackFaces } from "./geometry";

function emptyTrackFaces(): TrackFaces {
  return {
    faces: [],
    labels: [],
    archUids: new Set<string>(),
    bounds: { minX: 0, maxX: 0, minZ: 0, maxZ: 0, maxY: 0 },
  };
}

describe("buildTrackMesh malformed track faces", () => {
  it("returns empty mesh buffers without throwing for non-object track faces", () => {
    for (const bad of [null, undefined, 42, "bad", []]) {
      expect(() => buildTrackMesh(bad as never)).not.toThrow();
      const mesh = buildTrackMesh(bad as never);
      expect(mesh).toBeTruthy();
      expect(mesh.selected).toBeNull();
      for (const buffers of [mesh.road, mesh.walls, mesh.rails, mesh.paint]) {
        expect(buffers.positions).toHaveLength(0);
        expect(buffers.colors).toHaveLength(0);
        expect(buffers.indices).toHaveLength(0);
      }
    }
  });

  it("still builds a valid mesh for normal track faces", () => {
    const mesh = buildTrackMesh(emptyTrackFaces());
    expect(mesh.selected).toBeNull();
    expect(mesh.road.indices).toHaveLength(0);
  });
});
