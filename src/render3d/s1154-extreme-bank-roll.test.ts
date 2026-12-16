import { describe, expect, it } from "vitest";
import { buildTrackFaces } from "./geometry";
import { buildLayout } from "@/core/geom";
import { createPiece, createTrack } from "@/core/model/factory";
import type { TrackLayout } from "@/core/geom";

describe("S1154 banked geometry fallback", () => {
  it("an extreme finite roll produces finite mesh geometry", () => {
    const track = {
      ...createTrack(),
      pieces: ["start", "bank-30"].map((id) => createPiece(id)),
    };
    const layout = buildLayout(track) as TrackLayout;
    for (const piece of layout.pieces) {
      for (const sample of piece.samples.centerline) sample.roll = Number.MAX_VALUE;
      for (const sample of piece.samples.left) sample.roll = Number.MAX_VALUE;
      for (const sample of piece.samples.right) sample.roll = Number.MAX_VALUE;
      if (piece.samples.surfaces) {
        for (const surface of piece.samples.surfaces) {
          for (const sample of surface.centerline) sample.roll = Number.MAX_VALUE;
          for (const sample of surface.left) sample.roll = Number.MAX_VALUE;
          for (const sample of surface.right) sample.roll = Number.MAX_VALUE;
        }
      }
    }

    const faces = buildTrackFaces(layout, "height");
    const points = faces.faces.flatMap((face) => face.points).flat();
    expect(points.length).toBeGreaterThan(0);
    expect(points.every(Number.isFinite)).toBe(true);
  });
});
