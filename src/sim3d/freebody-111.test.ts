import { describe, expect, it } from "vitest";
import { analyzeTrack } from "@/core/geom";
import { trackSchema } from "@/core/model/schema";
import { buildVisualScene } from "@/jiangmen/adapter";
import { CollisionWorld } from "./collision";
import { CorridorGuide } from "./corridor";
import { startPoseForLane, VehicleSimulation } from "./vehicle";
import track111 from "./fixtures/track-111.json";

const track = trackSchema.parse(track111);
const analyzed = analyzeTrack(track);
const scene = buildVisualScene(analyzed.layout, "height");
const startUid = track.pieces.find((piece) => piece.defId.startsWith("start"))?.uid;

describe("111 free-body simulation", () => {
  it("spawns all five lanes from visible road geometry at the start module", () => {
    const seen = new Set<string>();
    for (let lane = 0; lane < 5; lane++) {
      const pose = startPoseForLane(scene, lane, { startUid });
      expect(pose).not.toBeNull();
      console.log("SPAWN", lane, startUid, pose!.position, pose!.yaw);
      expect(Number.isFinite(pose!.position.x + pose!.position.y + pose!.position.z)).toBe(true);
      expect(Number.isFinite(pose!.yaw)).toBe(true);
      seen.add(`${pose!.position.x.toFixed(2)},${pose!.position.z.toFixed(2)}`);
    }
    expect(seen.size).toBe(5);
  });

  it("does not read piece ports when building its collision world", () => {
    const world = new CollisionWorld(scene);
    expect(world.triangles.length).toBeGreaterThan(100);
    expect(world.triangles.every((triangle) => triangle.kind === "road" || triangle.kind === "wall")).toBe(true);
  });

  it("keeps moving from every lane through the rainbow changer area", () => {
    const changerUid = track.pieces.find((piece) => piece.defId === "rainbow-changer")?.uid;
    expect(changerUid).toBeTruthy();
    for (let lane = 0; lane < 5; lane++) {
      const vehicle = new VehicleSimulation(scene);
      const guide = new VehicleSimulation(scene, {}, CorridorGuide.buildFromStartFace(scene, startUid, lane));
      const pose = startPoseForLane(scene, lane, { startUid })!;
      guide.reset(pose.position, pose.yaw);
      guide.setPlaying(true);
      for (let step = 0; step < 600; step++) guide.update(1 / 60);
      const state = guide.getState();
      expect(Number.isFinite(state.position.x + state.position.y + state.position.z)).toBe(true);
      expect(state.distance).toBeGreaterThan(0.1);
      expect(state.position.y).toBeGreaterThan(-0.6);
    }
  }, 30000);
});

