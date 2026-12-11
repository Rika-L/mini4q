import { expect, it } from "vitest";
import { analyzeTrack } from "@/core/geom";
import { buildTrackLayout, buildVisualScene } from "@/jiangmen/adapter";
import track1111 from "./fixtures/track-1111.json";
import { trackSchema } from "@/core/model/schema";
import { buildVisualLanePaths } from "./visual-path";
import { sampleVisualPath } from "./visual-path";

it("不同车道路径长度不同，用同一弧长采样会落到不同位置", () => {
  const core = analyzeTrack(trackSchema.parse(track1111)).layout;
  const kl = buildTrackLayout(core);
  const scene = buildVisualScene(core, "height");
  const paths = buildVisualLanePaths({
    moduleIds: kl.modules.map((m) => m.id),
    laneSegments: Array.from({ length: 5 }, (_, l) => kl.lanes.find((e) => e.index === l)!.segments as Array<Array<{ x: number; y: number }>>),
    joinedPairs: core.closure.joinedPairs,
    heightProfiles: core.pieces.map((piece) => Array.from({ length: 5 }, (_, lane) => {
      const s = piece.samples.surfaces?.find((e) => e.lane === lane);
      return (s?.centerline ?? piece.samples.centerline).map((p) => (p.z ?? 0) / 1000);
    })),
  }, scene);
  console.log("lane lengths:", paths.map((p) => p.length.toFixed(1)).join(", "));
  const dist = 20;
  const positions = paths.map((p) => sampleVisualPath(p, dist % p.length)!);
  console.log("same arc distance=20m -> positions:", positions.map((p) => `(${p.x.toFixed(2)},${p.z.toFixed(2)})`).join(" "));
  // 归一化进度应该让各车道落在对应位置
  const t = 20 / paths[2]!.length;
  const normalized = paths.map((p) => sampleVisualPath(p, t * p.length)!);
  console.log("same normalized t -> positions:", normalized.map((p) => `(${p.x.toFixed(2)},${p.z.toFixed(2)})`).join(" "));
  expect(new Set(paths.map((p) => Math.round(p.length * 10))).size).toBeGreaterThan(1);
});
