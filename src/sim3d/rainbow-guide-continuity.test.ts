import { describe, expect, it } from "vitest";
import { analyzeTrack } from "../core/geom";
import { trackSchema } from "../core/model/schema";
import { buildVisualScene } from "../jiangmen/adapter";
import { CorridorGuide } from "./corridor";
import track111 from "./fixtures/track-111.json";

describe("rainbow changer guide continuity", () => {
  it("continues past the changer instead of ending on its ramp crest", () => {
    const track = trackSchema.parse(track111);
    const scene = buildVisualScene(analyzeTrack(track).layout, "height");
    const startUid = track.pieces.find((piece) => piece.defId.startsWith("start"))?.uid;
    for (let lane = 0; lane < 5; lane++) {
      const guide = CorridorGuide.buildFromStartFace(scene, startUid, lane);
      const last = guide.waypoints.at(-1)!;
      expect(guide.waypoints.length, `lane ${lane} guide length`).toBeGreaterThan(484);
      expect(Math.abs(last.x), `lane ${lane} guide reaches the exit`).toBeGreaterThan(1.5);
    }
  });
});
