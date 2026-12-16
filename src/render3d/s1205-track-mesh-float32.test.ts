import { describe, expect, it } from "vitest";
import { buildLayout } from "@/core/geom";
import { createPiece, createTrack } from "@/core/model/factory";
import { buildTrackFaces, buildTrackMesh, type TrackFaces } from "./geometry";

function trackFaces(): TrackFaces {
  const track = { ...createTrack(), pieces: [createPiece("start"), createPiece("straight-full")] };
  return buildTrackFaces(buildLayout(track), "height");
}

describe("S1205 track mesh float32 positions", () => {
  it("omits faces whose finite coordinates overflow float32 storage", () => {
    const faces = trackFaces();
    const face = faces.faces[0]!;
    for (const point of face.points) {
      point[0] = Number.MAX_VALUE;
      point[1] = Number.MAX_VALUE;
      point[2] = Number.MAX_VALUE;
    }

    const mesh = buildTrackMesh(faces, face.pieceUid);
    for (const buffer of [mesh.road, mesh.walls, mesh.rails, mesh.paint, mesh.selected]) {
      if (!buffer) continue;
      expect(buffer.positions.every(Number.isFinite)).toBe(true);
    }
  });

  it("keeps ordinary track meshes unchanged", () => {
    const faces = trackFaces();
    const mesh = buildTrackMesh(faces, faces.faces[0]!.pieceUid);
    expect(mesh.road.positions.length).toBeGreaterThan(0);
    expect(mesh.road.positions.every(Number.isFinite)).toBe(true);
  });
});
