import { describe, expect, it } from "vitest";
import type { TrackLayout } from "@/core/geom";
import { buildTrackFaces, type TrackFaces } from "./geometry";

function emptyTrackFaces(): TrackFaces {
  return {
    faces: [],
    labels: [],
    archUids: new Set<string>(),
    bounds: { minX: 0, maxX: 0, minZ: 0, maxZ: 0, maxY: 0 },
  };
}

describe("buildTrackFaces malformed layout", () => {
  it("returns empty faces without throwing for non-object layouts", () => {
    for (const bad of [null, undefined, 42, "bad", []]) {
      expect(() => buildTrackFaces(bad as never, "height")).not.toThrow();
      const built = buildTrackFaces(bad as never, "height");
      expect(built).toBeTruthy();
      expect(built.faces).toEqual([]);
      expect(built.labels).toEqual([]);
      expect(built.archUids.size).toBe(0);
      expect(built.bounds).toEqual(emptyTrackFaces().bounds);
    }
  });

  it("still renders a valid layout unchanged", () => {
    const layout = { pieces: [], trackWidth: 5 } as unknown as TrackLayout;
    const built = buildTrackFaces(layout, "family");
    expect(built.faces).toEqual([]);
  });
});
