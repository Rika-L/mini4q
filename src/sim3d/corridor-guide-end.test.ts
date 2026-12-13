import { describe, expect, it } from "vitest";
import { analyzeTrack } from "../core/geom";
import { trackSchema } from "../core/model/schema";
import { buildVisualScene } from "../jiangmen/adapter";
import { CorridorGuide } from "./corridor";

const track = trackSchema.parse({
  version: 1, id: "lightning-guide", name: "lightning guide", rails: 5,
  createdAt: "2026-12-12T00:00:00.000Z", updatedAt: "2026-12-12T00:00:00.000Z",
  pieces: [
    { uid: "start", defId: "start-120", turn: 0, flip: false, free: { x: 0, y: 0, heading: 0 }, autoTurn: false },
    { uid: "lead", defId: "straight-full", turn: 0, flip: false, autoTurn: false },
    { uid: "changer", defId: "lightning-dragon-changer", turn: 0, flip: false, autoTurn: false },
    { uid: "tail", defId: "straight-full", turn: 0, flip: false, autoTurn: false },
  ],
});

describe("lightning guide", () => {
  it("never steers backward after the lane-4 guide ends", () => {
    const scene = buildVisualScene(analyzeTrack(track).layout, "height");
    const guide = CorridorGuide.buildFromStartFace(scene, "start", 4);
    const position = { x: 5.5, y: 0.045, z: 0.28 };
    const heading = { x: 1, y: 0, z: 0 };
    const target = guide.targetAhead(position, 1.1, heading);
    expect(target).not.toBeNull();
    // Car heading is +x; a target with negative x component is behind it.
    expect(target!.x - position.x).toBeGreaterThan(0);
    expect(target!.y).toBeCloseTo(position.y, 2);
  });

  it("syncs layer height without advancing the steering cursor", () => {
    const scene = buildVisualScene(analyzeTrack(track).layout, "height");
    const guide = CorridorGuide.buildFromStartFace(scene, "start", 2);
    expect(guide.waypoints.length).toBeGreaterThan(10);
    const before = guide.targetAhead(guide.waypoints[2]!, 0.4)!;
    const nearest = guide.waypoints[4]!;
    guide.syncHeight({ x: nearest.x, y: nearest.y, z: nearest.z });
    expect(guide.targetY).toBeCloseTo(nearest.y, 6);
    // syncHeight must not move the guide cursor; the next target is still
    // selected relative to the steering point chosen above.
    const after = guide.targetAhead({ x: before.x, y: before.y, z: before.z }, 0.4);
    expect(after).not.toBeNull();
  });

  it("full-scans waypoints when the cursor is trapped on another changer layer", () => {
    const scene = buildVisualScene(analyzeTrack(track).layout, "height");
    const guide = CorridorGuide.build(scene);
    guide.waypoints.length = 0;
    guide.waypoints.push(
      { x: 0, y: 0, z: 0 },
      { x: 0.5, y: 0, z: 0 },
      { x: 1, y: 0, z: 0 },
      { x: 1.05, y: 0.65, z: 0 },
      { x: 1.5, y: 0.65, z: 0 },
    );
    guide.targetAhead({ x: 0.9, y: 0, z: 0 }, 0.4);

    const upperCar = { x: 1.02, y: 0.65, z: 0 };
    const target = guide.targetAhead(upperCar, 0.4, { x: 1, y: 0, z: 0 }, upperCar.y);
    expect(target).not.toBeNull();
    expect(guide.targetY).toBeCloseTo(0.65, 6);
    expect(target!.y).toBeCloseTo(0.65, 6);
  });
});
