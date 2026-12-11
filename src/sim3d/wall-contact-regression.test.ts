import { describe, expect, it } from "vitest";
import { analyzeTrack } from "@/core/geom";
import { trackSchema } from "@/core/model/schema";
import { buildVisualScene } from "@/jiangmen/adapter";
import { CorridorGuide } from "./corridor";
import { CollisionWorld } from "./collision";
import track111 from "./fixtures/track-111.json";
import { startPoseForLane, VehicleSimulation } from "./vehicle";

const track = trackSchema.parse(track111);
const scene = buildVisualScene(analyzeTrack(track).layout, "height");
const startUid = track.pieces.find((piece) => piece.defId.startsWith("start"))?.uid;
const changerUid = "mxfjivju-q9i9oqq0";

/** Near-coplanar wall normals must stay flipped towards the car, otherwise the tangent yaw flips. */
describe("near-coplanar wall contact", () => {
  it("returns a normal pointing from the wall toward the car", () => {
    const scene = {
      faces: [{
        type: "wall",
        moduleId: "thin-wall",
        laneIndex: null,
        points: [
          { x: 1, y: -100, z: 0 }, { x: 1, y: 100, z: 0 },
          { x: 1, y: 100, z: 100 }, { x: 1, y: -100, z: 100 },
        ],
      }],
    } as unknown as Parameters<typeof buildVisualScene>[1];
    // Use the scene shape consumed by CollisionWorld directly.
    const world = new CollisionWorld(scene as never);
    const result = world.resolveWalls({ x: 0.01005, y: 0.5, z: 0 }, { x: -1, y: 0, z: 0 }, 0.055, 0.08, 0.02, 1 / 240, 0.6);
    expect(result.contacts).toBeGreaterThan(0);
    expect(result.normal).not.toBeNull();
    expect(result.normal!.x).toBeGreaterThan(0.9);
  });
});

describe("111 wall-contact regression", () => {
  it("recovers from a low-speed wall wedge without staying stopped", () => {
    for (let lane = 0; lane < 5; lane++) {
      const guide = CorridorGuide.buildFromStartFace(scene, startUid, lane);
      const pose = startPoseForLane(scene, lane, { startUid })!;
      const vehicle = new VehicleSimulation(scene, {}, guide);
      vehicle.setParams({ engineForce: 0.25, stallForce: 1 });
      vehicle.reset(pose.position, pose.yaw);
      vehicle.setPlaying(true);
      let longestStop = 0;
      let stop = 0;
      for (let step = 0; step < 8 * 60; step++) {
        vehicle.update(1 / 60);
        const state = vehicle.getState();
        if (Math.hypot(state.velocity.x, state.velocity.z) < 0.04) {
          stop++;
          longestStop = Math.max(longestStop, stop);
        } else {
          stop = 0;
        }
      }
      expect(longestStop, `lane ${lane} recovers from a low-speed stall`).toBeLessThan(120);
      expect(vehicle.getState().distance, `lane ${lane} keeps moving`).toBeGreaterThan(2);
    }
  }, 60000);

  it("keeps every lane on the road through the changer", () => {
    for (let lane = 0; lane < 5; lane++) {
      const guide = CorridorGuide.buildFromStartFace(scene, startUid, lane);
      const pose = startPoseForLane(scene, lane, { startUid })!;
      const vehicle = new VehicleSimulation(scene, {}, guide);
      vehicle.reset(pose.position, pose.yaw);
      vehicle.setPlaying(true);
      let airborne = 0;
      let changerFrames = 0;
      for (let step = 0; step < 16 * 60; step++) {
        vehicle.update(1 / 60);
        const state = vehicle.getState();
        if (!state.grounded) airborne++;
        if (state.uid === changerUid) changerFrames++;
      }
      expect(changerFrames, `lane ${lane} reached the changer`).toBeGreaterThan(0);
      expect(airborne, `lane ${lane} stayed on the road`).toBeLessThan(30);
    }
  });
});
