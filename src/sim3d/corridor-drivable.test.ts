import { describe, expect, it } from "vitest";
import { analyzeTrack } from "../core/geom";
import { trackSchema } from "../core/model/schema";
import { buildVisualScene } from "../jiangmen/adapter";
import { CorridorGuide } from "./corridor";

const track = trackSchema.parse({
  version: 1,
  id: "corridor-drivable-repro",
  name: "换道器引导路径过滤",
  rails: 5,
  createdAt: "2026-12-11T00:00:00.000Z",
  updatedAt: "2026-12-11T00:00:00.000Z",
  pieces: [
    { uid: "start", defId: "start-120", turn: 0, flip: false, free: { x: 0, y: 0, heading: 0 }, autoTurn: false },
    { uid: "changer", defId: "lightning-dragon-changer", turn: 0, flip: false, autoTurn: false },
    { uid: "tail", defId: "straight-full", turn: 0, flip: false, autoTurn: false },
  ],
});

describe("corridor guide drivable filtering", () => {
  it("routes every lane onto drivable road, including the lane-4 bridge", () => {
    const scene = buildVisualScene(analyzeTrack(track).layout, "height");
    for (let lane = 0; lane < 5; lane++) {
      const guide = CorridorGuide.buildFromStartFace(scene, "start", lane);
      expect(guide.waypoints.length, `lane ${lane} has waypoints`).toBeGreaterThan(0);
      const maxY = Math.max(...guide.waypoints.map((point) => point.y));
      if (lane === 4) {
        // The lightning changer's top lane is a real, drivable bridge that
        // climbs above the lower deck. The guide must follow it, otherwise the
        // free-body car has no steering target once it starts climbing.
        expect(maxY, "lane 4 follows the drivable bridge").toBeGreaterThan(1.5);
      } else {
        expect(maxY, `lane ${lane} stays on the lower road`).toBeLessThan(0.5);
      }
    }
  });
});
