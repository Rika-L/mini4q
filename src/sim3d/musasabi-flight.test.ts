import { describe, expect, it } from "vitest";
import { analyzeTrack } from "@/core/geom";
import { trackSchema } from "@/core/model/schema";
import { buildVisualScene } from "@/jiangmen/adapter";
import { findMusasabiFlightZones } from "./musasabi-flight";

const makeTrack = (defId: string) => trackSchema.parse({
  version: 1, id: "p", name: "p", rails: 5,
  createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z",
  pieces: [
    { uid: "start", defId: "start", turn: 0, flip: false },
    { uid: "s0", defId: "straight-full", turn: 0, flip: false },
    { uid: "target", defId, turn: 0, flip: false },
    { uid: "s1", defId: "straight-full", turn: 0, flip: false },
  ],
});

describe("飞鼠飞行区识别", () => {
  it("从 scene 识别出飞鼠起跳坡与落地坡", () => {
    const scene = buildVisualScene(analyzeTrack(makeTrack("musasabi-changer")).layout, "height");
    const zones = findMusasabiFlightZones(scene);
    expect(zones).toHaveLength(1);
    const zone = zones[0]!;
    expect(zone.moduleId).toBe("target");
    expect(zone.rampTopY).toBeGreaterThan(0.05);
    expect(zone.launch.x).toBeLessThan(zone.land.x);
    expect(zone.launch.y).toBeCloseTo(zone.land.y, 1);
  });

  it("普通零件不产生飞行区", () => {
    const scene = buildVisualScene(analyzeTrack(makeTrack("rainbow-changer")).layout, "height");
    expect(findMusasabiFlightZones(scene)).toHaveLength(0);
  });
});
