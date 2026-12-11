import { describe, expect, it } from "vitest";
import { analyzeTrack } from "../core/geom";
import { trackSchema } from "../core/model/schema";
import { buildVisualScene } from "../jiangmen/adapter";
import { CorridorGuide } from "./corridor";

function bankScene() {
  const track = trackSchema.parse({
    version: 1,
    id: "guide-bank-end",
    name: "guide bank end",
    rails: 5,
    createdAt: "2026-12-12T00:00:00.000Z",
    updatedAt: "2026-12-12T00:00:00.000Z",
    pieces: [
      { uid: "start", defId: "start-120", turn: 0, flip: false, free: { x: 0, y: 0, heading: 0 }, autoTurn: false },
      { uid: "ramp", defId: "bank-30", turn: 0, flip: false, autoTurn: false },
    ],
  });
  return { scene: buildVisualScene(analyzeTrack(track).layout, "height"), startUid: "start" };
}

describe("corridor guide banked dead end", () => {
  it("aims forward while preserving road height after the final waypoint", () => {
    const { scene, startUid } = bankScene();
    const guide = CorridorGuide.buildFromStartFace(scene, startUid, 2);
    const last = guide.waypoints.at(-1)!;
    const target = guide.targetAhead({ x: last.x + 0.3, y: last.y, z: last.z }, 1.1, { x: 1, y: 0, z: 0 });
    expect(target).not.toBeNull();
    expect(target!.x - (last.x + 0.3), "target is ahead of the car").toBeGreaterThan(0.5);
    expect(Math.abs(target!.y - last.y), "target stays on the road surface").toBeLessThan(0.05);
  });
});
