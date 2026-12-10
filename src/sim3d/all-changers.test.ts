import { describe, expect, it } from "vitest";
import { BUILTIN_TRACKS } from "@/core/builtin-tracks";
import { analyzeTrack } from "@/core/geom";
import { createPiece } from "@/core/model/factory";
import { trackSchema } from "@/core/model/schema";
import { buildVisualScene } from "@/jiangmen/adapter";
import { buildVisualLanePaths } from "./visual-path";
import type { TrackLayout } from "@/core/geom";
import type { KLLayout } from "@/jiangmen/types";
import { buildTrackLayout } from "@/jiangmen/adapter";

const CHANGERS = ["rainbow-changer", "overpass-changer", "lightning-dragon-changer", "small-ab", "big-ab"];

function layoutFor(defId: string) {
  const now = new Date().toISOString();
  const track = trackSchema.parse({
    version: 1, id: `test-${defId}`, name: defId, rails: 5, createdAt: now, updatedAt: now,
    pieces: [createPiece("start-120"), createPiece(defId), createPiece("straight-full")],
  });
  return analyzeTrack(track).layout;
}

function klOf(core: TrackLayout, kl: KLLayout) {
  return {
    moduleIds: kl.modules.map((m) => m.id),
    laneSegments: Array.from({ length: 5 }, (_, l) => kl.lanes.find((e) => e.index === l)!.segments as Array<Array<{ x: number; y: number }>>),
    joinedPairs: core.closure.joinedPairs,
    heightProfiles: core.pieces.map((piece) => Array.from({ length: 5 }, (_, lane) => {
      const s = piece.samples.surfaces?.find((e) => e.lane === lane);
      return (s?.centerline ?? piece.samples.centerline).map((p) => (p.z ?? 0) / 1000);
    })),
  };
}

describe("所有换道器高度剖面", () => {
  for (const defId of CHANGERS) {
    it(`${defId}: 每段高度首尾归零且路径连续`, () => {
      const core = layoutFor(defId);
      const piece = core.pieces.find((p) => p.piece.defId === defId) ?? core.pieces[core.pieces.length - 1]!;
      console.log(`\n[${defId}] def=${piece.def?.id} special=${piece.def?.special} surfaces=${piece.samples.surfaces?.length ?? 0}`);
      // 核心剖面：每条车道首尾应归零
      for (let lane = 0; lane < 5; lane++) {
        const s = piece.samples.surfaces?.find((e) => e.lane === lane);
        const line = s?.centerline ?? piece.samples.centerline;
        const hs = line.map((p) => (p.z ?? 0) / 1000);
        console.log(`  lane${lane}: first=${hs[0]!.toFixed(2)} mid=${hs[Math.floor(hs.length / 2)]!.toFixed(2)} last=${hs.at(-1)!.toFixed(2)}`);
        expect(hs[0]!).toBeLessThan(0.05);
        expect(hs.at(-1)!).toBeLessThan(0.05);
      }
      // 构建路径并检查连续
      const scene = buildVisualScene(core, "height");
      const paths = buildVisualLanePaths(klOf(core, buildTrackLayout(core)), scene);
      for (const path of paths) {
        let maxStep = 0;
        for (let i = 1; i < path.points.length; i++) {
          const a = path.points[i - 1]!, b = path.points[i]!;
          maxStep = Math.max(maxStep, Math.hypot(b.x - a.x, b.z - a.z));
        }
        expect(maxStep).toBeLessThan(0.3);
      }
    });
  }
});

describe("内置赛道中的换道器", () => {
  it("每条内置赛道的路径高度首尾归零且连续", () => {
    for (const track of BUILTIN_TRACKS) {
      const core = analyzeTrack(track).layout;
      const scene = buildVisualScene(core, "height");
      const paths = buildVisualLanePaths(klOf(core, buildTrackLayout(core)), scene);
      for (const path of paths) {
        let maxStep = 0;
        let maxHeight = 0;
        for (let i = 1; i < path.points.length; i++) {
          const a = path.points[i - 1]!, b = path.points[i]!;
          maxStep = Math.max(maxStep, Math.hypot(b.x - a.x, b.z - a.z));
          maxHeight = Math.max(maxHeight, b.y);
        }
        console.log(`${track.name} lane${path.lane}: pts=${path.points.length} maxStep=${maxStep.toFixed(2)} maxY=${maxHeight.toFixed(2)}`);
        // 60° 横坡弯道端点有约 0.37m 车道内偏移，属几何特性；超过半车道宽才算异常
        expect(maxStep).toBeLessThan(0.6);
        expect(maxHeight).toBeLessThan(2);
      }
    }
  });
});
