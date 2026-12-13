import { describe, expect, it } from "vitest";
import { analyzeTrack } from "@/core/geom";
import { trackSchema } from "@/core/model/schema";
import { buildVisualScene } from "@/jiangmen/adapter";
import { CorridorGuide } from "./corridor";
import { startPoseForLane, VehicleSimulation } from "./vehicle";

function makeTrack(flipChanger: boolean) {
  return trackSchema.parse({
    version: 1, id: "flip-changer-diag", name: "flip changer diag", rails: 5,
    createdAt: "2026-12-11T00:00:00.000Z", updatedAt: "2026-12-11T00:00:00.000Z",
    pieces: [
      { uid: "start", defId: "start-120", turn: 0, flip: false, autoTurn: false },
      { uid: "lead", defId: "straight-full", turn: 0, flip: false, autoTurn: false },
      { uid: "changer", defId: "lightning-dragon-changer", turn: 0, flip: flipChanger, autoTurn: false },
      { uid: "tail", defId: "straight-full", turn: 0, flip: false, autoTurn: false },
      { uid: "tail2", defId: "straight-full", turn: 0, flip: false, autoTurn: false },
    ],
  });
}

describe("flipped changer", () => {
  it("crosses just as cleanly as the unflipped changer", () => {
    for (const flip of [false, true]) {
      const scene = buildVisualScene(analyzeTrack(makeTrack(flip)).layout, "height");
      for (let lane = 0; lane < 5; lane++) {
        const guide = CorridorGuide.buildFromStartFace(scene, "start", lane);
        const pose = startPoseForLane(scene, lane, { startUid: "start" })!;
        const vehicle = new VehicleSimulation(scene, {}, guide);
        vehicle.reset(pose.position, pose.yaw);
        vehicle.setPlaying(true);
        let changerRun = 0;
        let maxRun = 0;
        let reached = false;
        let passed = false;
        for (let step = 0; step < 20 * 60; step++) {
          vehicle.update(1 / 60);
          const state = vehicle.getState();
          if (state.uid === "changer") { changerRun++; reached = true; maxRun = Math.max(maxRun, changerRun); }
          else { changerRun = 0; if (reached && state.uid === "tail") passed = true; }
        }
        expect(reached, `flip=${flip} lane ${lane} reaches the changer`).toBe(true);
        expect(passed, `flip=${flip} lane ${lane} leaves the changer`).toBe(true);
        // A wheeled car should cross the changer in about a second; a stall
        // or a wrong-way guide would show up as a much longer consecutive run.
        expect(maxRun, `flip=${flip} lane ${lane} crosses promptly`).toBeLessThan(120);
      }
    }
  }, 120000);
});
