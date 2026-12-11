import { describe, expect, it } from "vitest";
import { analyzeTrack } from "../core/geom";
import { trackSchema } from "../core/model/schema";
import { buildVisualScene } from "../jiangmen/adapter";
import canyon from "./fixtures/original-canyon-echo.json";
import track111 from "./fixtures/track-111.json";
import type { PhysicsParams } from "./freebody-types";
import { CorridorGuide } from "./corridor";
import { startPoseForLane, VehicleSimulation } from "./vehicle";

const layouts: Array<{ name: string; track: ReturnType<typeof trackSchema.parse>; startUid: string }> = [
  { name: "track-111", track: trackSchema.parse(track111), startUid: track111.pieces.find((piece) => piece.defId.startsWith("start"))?.uid ?? "" },
  { name: "canyon", track: trackSchema.parse(canyon), startUid: "original-canyon-echo-0" },
];

const patches: Array<{ name: string; params: Partial<PhysicsParams> }> = [
  { name: "default", params: {} },
  { name: "slow motor", params: { engineForce: 0.1, maxSpeed: 1 } },
  { name: "fast motor", params: { engineForce: 8, stallForce: 8, maxSpeed: 15 } },
  { name: "low grip", params: { lateralGripMu: 0.2, wheelGrip: 1, frictionCircleStrength: 1 } },
  { name: "sticky walls", params: { wallFriction: 0.1, wallAssist: 0 } },
];

describe("all tracks under extreme tuning", () => {
  it("keeps every lane finite and moving", () => {
    for (const layout of layouts) {
      const scene = buildVisualScene(analyzeTrack(layout.track).layout, "height");
      for (const patch of patches) {
        for (let lane = 0; lane < 5; lane++) {
          const pose = startPoseForLane(scene, lane, { startUid: layout.startUid });
          expect(pose, `${layout.name} lane ${lane} has a start pose`).not.toBeNull();
          const guide = CorridorGuide.buildFromStartFace(scene, layout.startUid, lane);
          const vehicle = new VehicleSimulation(scene, patch.params, guide);
          vehicle.reset(pose!.position, pose!.yaw);
          vehicle.setPlaying(true);
          let longestStall = 0;
          let stall = 0;
          let airborne = 0;
          let maxDistance = 0;
          for (let step = 0; step < 20 * 60; step++) {
            vehicle.update(1 / 60);
            const state = vehicle.getState();
            const sum = state.position.x + state.position.y + state.position.z + state.speed + state.distance;
            expect(Number.isFinite(sum), `${layout.name} ${patch.name} lane ${lane} step ${step}`).toBe(true);
            if (!state.grounded) airborne++;
            maxDistance = Math.max(maxDistance, state.distance);
            if (Math.hypot(state.velocity.x, state.velocity.z) < 0.05) {
              stall++;
              longestStall = Math.max(longestStall, stall);
            } else {
              stall = 0;
            }
          }
          const state = vehicle.getState();
          const label = `${layout.name} ${patch.name} lane ${lane}`;
          expect(longestStall, `${label} does not stall`).toBeLessThan(180);
          expect(airborne, `${label} stays mostly grounded`).toBeLessThan(600);
          expect(maxDistance, `${label} keeps moving`).toBeGreaterThan(2);
        }
      }
    }
  }, 600000);
});
