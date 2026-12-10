import { describe, expect, it } from "vitest";
import { analyzeTrack } from "@/core/geom";
import { buildTrackLayout } from "@/jiangmen/adapter";
import { buildVisualScene } from "@/jiangmen/adapter";
import { BUILTIN_TRACKS } from "@/core/builtin-tracks";
import track1111 from "./fixtures/track-1111.json";
import { trackSchema } from "@/core/model/schema";
import { buildVisualLanePaths, sampleVisualPath } from "./visual-path";


function klLayoutOf(core: ReturnType<typeof analyzeTrack>["layout"], kl: ReturnType<typeof buildTrackLayout>) {
  return {
    moduleIds: kl.modules.map((m) => m.id),
    laneSegments: Array.from({ length: 5 }, (_, l) => kl.lanes.find((e) => e.index === l)!.segments as Array<Array<{ x: number; y: number }>>),
    joinedPairs: core.closure.joinedPairs,
    heightProfiles: core.pieces.map((piece) =>
      Array.from({ length: 5 }, (_, lane) => {
        const surface = piece.samples.surfaces?.find((entry) => entry.lane === lane);
        const line = surface?.centerline ?? piece.samples.centerline;
        return line.map((sample) => (sample.z ?? 0) / 1000);
      }),
    ),
  };
}

describe("逐车道三维行驶路径", () => {
  it("1111 赛道路径连续闭合，没有车道间乱串", () => {
    const core = analyzeTrack(trackSchema.parse(track1111)).layout;
    const scene = buildVisualScene(core, "height");
    const kl = buildTrackLayout(core);
    const paths = buildVisualLanePaths(klLayoutOf(core, kl), scene);
    expect(paths).toHaveLength(5);
    for (const path of paths) {
      expect(path.points.length).toBeGreaterThan(100);
      // 相邻点距离应平滑，不应出现 > 0.3m 的横向跳变
      let maxStep = 0;
      for (let i = 1; i < path.points.length; i++) {
        const a = path.points[i - 1]!;
        const b = path.points[i]!;
        maxStep = Math.max(maxStep, Math.hypot(b.x - a.x, b.z - a.z));
      }
      expect(maxStep).toBeLessThan(0.3);
    }
    // 路径覆盖完整赛道（~100m）
    expect(paths[2]!.length).toBeGreaterThan(40);
  });

  it("彩虹换道器 4 条翻顶车道 + 1 条贴地车道", () => {
    const core = analyzeTrack(trackSchema.parse(track1111)).layout;
    const scene = buildVisualScene(core, "height");
    const kl = buildTrackLayout(core);
    const paths = buildVisualLanePaths(klLayoutOf(core, kl), scene);
    const rainbow = core.pieces.find((piece) => piece.def?.special === "rainbow");
    expect(rainbow).toBeDefined();
    const uid = rainbow!.piece.uid;
    const peaks = paths.map((path) => {
      const ys = path.points.filter((point) => point.uid === uid).map((point) => point.y);
      return Math.max(...ys);
    });
    // 至少 4 条车道爬到 0.6m 以上，且存在一条明显更低的贴地车道
    expect(peaks.filter((peak) => peak > 0.6).length).toBeGreaterThanOrEqual(4);
    expect(Math.min(...peaks)).toBeLessThan(Math.max(...peaks) * 0.6);

    // 关键：出彩虹后高度必须回到地面，否则车会一直挂在拱顶
    for (let lane = 0; lane < 5; lane++) {
      const path = paths[lane]!;
      const indices = path.points.map((p, i) => (p.uid === uid ? i : -1)).filter((i) => i >= 0);
      if (indices.length < 2) continue;
      const end = path.points[indices.at(-1)!]!;
      const next = path.points[indices.at(-1)! + 2];
      expect(end.y).toBeLessThan(0.1);
      if (next) expect(next.y).toBeLessThan(0.15);
    }
  });

  it("内置赛道每条车道都能按弧长采样", () => {
    const core = analyzeTrack(BUILTIN_TRACKS[0]!).layout;
    const scene = buildVisualScene(core, "height");
    const kl = buildTrackLayout(core);
    const paths = buildVisualLanePaths(klLayoutOf(core, kl), scene);
    for (const path of paths) {
      const sampled = sampleVisualPath(path, path.length / 2);
      expect(sampled).not.toBeNull();
      expect(Number.isFinite(sampled!.x)).toBe(true);
      expect(Number.isFinite(sampled!.y)).toBe(true);
    }
  }, 15000);
});

describe("车道独立性", () => {
  it("1111 赛道 5 条车道路径互不重合", () => {
    const track = trackSchema.parse(track1111);
    const core = analyzeTrack(track).layout;
    const scene = buildVisualScene(core, "height");
    const paths = buildVisualLanePaths(klLayoutOf(core, buildTrackLayout(core)), scene);
    expect(paths).toHaveLength(5);
    for (let a = 0; a < 5; a++) {
      for (let b = a + 1; b < 5; b++) {
        const pa = paths[a]!.points[Math.floor(paths[a]!.points.length / 3)]!;
        const pb = paths[b]!.points[Math.floor(paths[b]!.points.length / 3)]!;
        const distance = Math.hypot(pa.x - pb.x, pa.z - pb.z);
        // 相邻车道中心间距约 12cm，允许小偏差但不应重合
        expect(distance).toBeGreaterThan(0.05);
      }
    }
  });
});
