import { describe, expect, it } from "vitest";
import type { KLLayout, KLVisualScene } from "@/jiangmen/types";
import { analyzeTrack } from "@/core/geom";
import { BUILTIN_TRACKS } from "@/core/builtin-tracks";
import { trackSchema } from "@/core/model/schema";
import track1111 from "./fixtures/track-1111.json";
import { buildTrackLayout, buildVisualScene } from "@/jiangmen/adapter";
import { buildVisualLanePaths, sampleVisualPath, type VisualLanePath } from "./visual-path";
import { cacheVisualPaths, currentPathLength, sampleCurrentPath, setCurrentLane } from "./path-cache";

function klLayoutOf(core: ReturnType<typeof analyzeTrack>["layout"], kl: KLLayout) {
  return {
    moduleIds: kl.modules.map((module) => module.id),
    laneSegments: Array.from({ length: 5 }, (_, index) =>
      kl.lanes.find((entry) => entry.index === index)?.segments as Array<Array<{ x: number; y: number }>> ?? []),
    joinedPairs: core.closure.joinedPairs,
    heightProfiles: core.pieces.map((piece) =>
      Array.from({ length: 5 }, (_, lane) => {
        const surface = piece.samples.surfaces?.find((entry) => entry.lane === lane);
        const line = surface?.centerline ?? piece.samples.centerline;
        return line.map((sample) => (sample.z ?? 0) / 1000);
      })),
  };
}

const builtinPathCache = new Map<number, VisualLanePath[]>();

function pathsForBuiltin(trackIndex: number): VisualLanePath[] {
  const cached = builtinPathCache.get(trackIndex);
  if (cached) return cached;
  const core = analyzeTrack(BUILTIN_TRACKS[trackIndex]!).layout;
  const paths = buildVisualLanePaths(klLayoutOf(core, buildTrackLayout(core)), buildVisualScene(core, "height"));
  builtinPathCache.set(trackIndex, paths);
  return paths;
}

function inspectPath(path: VisualLanePath) {
  let maxStep = 0;
  let minStep = Infinity;
  let zeroSteps = 0;
  let reversals = 0;
  let previousDx = 0;
  let previousDz = 0;
  let hasPrevious = false;
  for (let i = 1; i < path.points.length; i++) {
    const a = path.points[i - 1]!;
    const b = path.points[i]!;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dz = b.z - a.z;
    const distance = Math.hypot(dx, dy, dz);
    maxStep = Math.max(maxStep, distance);
    minStep = Math.min(minStep, distance);
    if (distance < 1e-4) zeroSteps++;
    const horizontal = Math.hypot(dx, dz);
    if (horizontal > 1e-4) {
      const cosine = hasPrevious
        ? (previousDx * dx + previousDz * dz) / (Math.hypot(previousDx, previousDz) * horizontal)
        : 1;
      // 只拦截接近 180° 的折返；采样残差造成的毫米级回摆不影响车头朝向。
      if (cosine < -0.999) reversals++;
      previousDx = dx;
      previousDz = dz;
      hasPrevious = true;
    }
  }
  const first = path.points[0]!;
  const last = path.points[path.points.length - 1]!;
  return {
    maxStep,
    minStep,
    zeroSteps,
    reversals,
    wrapGap: Math.hypot(last.x - first.x, last.y - first.y, last.z - first.z),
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
      expect(inspectPath(path).maxStep).toBeLessThan(0.3);
    }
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
    expect(peaks.filter((peak) => peak > 0.6).length).toBeGreaterThanOrEqual(4);
    expect(Math.min(...peaks)).toBeLessThan(Math.max(...peaks) * 0.6);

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
    const paths = pathsForBuiltin(0);
    for (const path of paths) {
      const sampled = sampleVisualPath(path, path.length / 2);
      expect(sampled).not.toBeNull();
      expect(Number.isFinite(sampled!.x)).toBe(true);
      expect(Number.isFinite(sampled!.y)).toBe(true);
    }
  }, 15000);

  it("4 条内置赛道 × 5 条车道：无跳变、无重复点、无水平折返、闭环无缺口", () => {
    expect(BUILTIN_TRACKS).toHaveLength(4);
    for (const trackIndex of BUILTIN_TRACKS.keys()) {
      const paths = pathsForBuiltin(trackIndex);
      expect(paths).toHaveLength(5);
      for (const [lane, path] of paths.entries()) {
        const quality = inspectPath(path);
        const label = `track=${trackIndex} lane=${lane}`;
        expect(path.closed, label).toBe(true);
        expect(quality.maxStep, label).toBeLessThan(0.2);
        expect(quality.minStep, label).toBeGreaterThan(0);
        expect(quality.zeroSteps, label).toBe(0);
        expect(quality.reversals, label).toBe(0);
        expect(quality.wrapGap, label).toBeLessThan(1e-6);
      }
    }
  }, 60000);
});

describe("连接处回归", () => {
  it("螺旋迷宫 35 号模块的 0.374m 原始断口被补成连续折线", () => {
    const paths = pathsForBuiltin(1);
    const uid = analyzeTrack(BUILTIN_TRACKS[1]!).layout.pieces[35]!.piece.uid;
    for (const path of paths) {
      const indices = path.points.map((p, i) => (p.uid === uid ? i : -1)).filter((i) => i >= 0);
      if (indices.length < 2) continue;
      for (let i = indices[0]! + 1; i <= indices.at(-1)!; i++) {
        const a = path.points[i - 1]!;
        const b = path.points[i]!;
        expect(Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z)).toBeLessThan(0.2);
      }
    }
  });

  it("云端阶梯首尾 0.30m 高度差由闭环段补齐，采样跨越圈尾不瞬移", () => {
    const paths = pathsForBuiltin(3);
    const core = analyzeTrack(BUILTIN_TRACKS[3]!).layout;
    const scene = buildVisualScene(core, "height");
    const kl = buildTrackLayout(core);
    for (const path of paths) {
      expect(inspectPath(path).wrapGap).toBeLessThan(1e-6);
      const before = sampleVisualPath(path, path.length - 0.1)!;
      const after = sampleVisualPath(path, path.length + 0.1)!;
      expect(Math.hypot(after.x - before.x, after.y - before.y, after.z - before.z)).toBeLessThan(0.3);
    }
    cacheVisualPaths(core, kl, scene as KLVisualScene, 2);
    setCurrentLane(2);
    const length = currentPathLength();
    const cachedBefore = sampleCurrentPath(length - 0.1)!;
    const cachedAfter = sampleCurrentPath(length + 0.1)!;
    expect(Math.hypot(cachedAfter.x - cachedBefore.x, cachedAfter.y - cachedBefore.y, cachedAfter.z - cachedBefore.z)).toBeLessThan(0.3);
  });

  it("负距离与超长距离都按闭环回绕", () => {
    const path = pathsForBuiltin(0)[2]!;
    const start = sampleVisualPath(path, 0)!;
    const wrapped = sampleVisualPath(path, -path.length)!;
    const twice = sampleVisualPath(path, path.length * 2)!;
    expect(Math.hypot(wrapped.x - start.x, wrapped.y - start.y, wrapped.z - start.z)).toBeLessThan(1e-6);
    expect(Math.hypot(twice.x - start.x, twice.y - start.y, twice.z - start.z)).toBeLessThan(1e-6);
  });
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
        expect(distance).toBeGreaterThan(0.05);
      }
    }
  });
});
