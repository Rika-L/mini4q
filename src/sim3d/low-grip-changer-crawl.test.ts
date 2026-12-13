import { describe, expect, it } from "vitest";
import { analyzeTrack } from "../core/geom";
import type { PhysicsParams } from "./freebody-types";
import { trackSchema } from "../core/model/schema";
import { buildVisualScene } from "../jiangmen/adapter";
import { CorridorGuide } from "./corridor";
import { startPoseForLane, VehicleSimulation } from "./vehicle";
import track111 from "./fixtures/track-111.json";

describe("low-grip changer crawl", () => {
  it("steers out of a low-grip, sticky-wall changer instead of crawling for a lap", () => {
    const track = trackSchema.parse(track111);
    const scene = buildVisualScene(analyzeTrack(track).layout, "height");
    const startUid = track.pieces.find((piece) => piece.defId.startsWith("start"))?.uid ?? "";
    const pose = startPoseForLane(scene, 4, { startUid });
    expect(pose).not.toBeNull();
    const params: PhysicsParams = {
      massKg: 0.15,
      engineForce: 5.627197922789492,
      stallForce: 1.6,
      brakeForce: 1.827119422284886,
      rollingResistance: 0.012,
      dragCoefficient: 0.012,
      wheelGrip: 7.4632905214093626,
      lateralGripMu: 0.21330488030798733,
      frictionCircleStrength: 0.7393427798524499,
      driveBias: 0.1,
      wallFriction: 0.09195657572709025,
      wallAssist: 3.106807488016784,
      restitution: 0.02,
      gravity: 9.81,
      maxSpeed: 9.394385479390621,
    };
    const guide = CorridorGuide.buildFromStartFace(scene, startUid, 4);
    const vehicle = new VehicleSimulation(scene, params, guide);
    vehicle.reset(pose!.position, pose!.yaw);
    vehicle.setPlaying(true);

    let longestStall = 0;
    let stall = 0;
    let maxDistance = 0;
    for (let step = 0; step < 120 * 60; step++) {
      vehicle.update(1 / 60);
      const state = vehicle.getState();
      expect(Number.isFinite(state.position.x + state.speed + state.distance), `step ${step}`).toBe(true);
      maxDistance = Math.max(maxDistance, state.distance);
      if (Math.hypot(state.velocity.x, state.velocity.z) < 0.12) {
        stall++;
        longestStall = Math.max(longestStall, stall);
      } else {
        stall = 0;
      }
    }
    expect(maxDistance).toBeGreaterThan(40);
    expect(longestStall, "no minute-long low-grip changer crawl").toBeLessThan(180);
  }, 180000);
});
