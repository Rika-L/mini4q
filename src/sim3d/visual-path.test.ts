import { describe, expect, it } from "vitest";
import { analyzeTrack } from "@/core/geom";
import { buildVisualScene, buildTrackLayout } from "@/jiangmen/adapter";
import { BUILTIN_TRACKS } from "@/core/builtin-tracks";
import track1111 from "./fixtures/track-1111.json";
import { trackSchema } from "@/core/model/schema";
import { buildVisualLanePaths, sampleVisualPath } from "./visual-path";

describe("从场景 road 面提取三维车道路径", () => {
  it("1111 赛道包含彩虹换道器，翻顶车道有明显高度", () => {
    const track = trackSchema.parse(track1111);
    const coreLayout = analyzeTrack(track).layout;
    const layout = buildTrackLayout(coreLayout);
    const scene = buildVisualScene(coreLayout, "height");
    const paths = buildVisualLanePaths(layout, scene);

    expect(paths).toHaveLength(5);
    for (const path of paths) expect(path.points.length).toBeGreaterThan(10);

    // 精确取彩虹换道器模块内的点，验证 4 条翻顶车道 + 1 条贴地车道
    const rainbow = coreLayout.pieces.find((piece) => piece.def?.special === "rainbow");
    expect(rainbow).toBeDefined();
    const uid = rainbow!.piece.uid;
    const peaks = paths.map((path) => {
      const ys = path.points.filter((point) => point.uid === uid).map((point) => point.y);
      return Math.max(...ys);
    });
    expect(peaks.slice(0, 4).every((peak) => peak > 0.6)).toBe(true);
    expect(peaks[4]!).toBeLessThan(0.1);
  });

  it("内置赛道每条车道都能按弧长采样", () => {
    const track = BUILTIN_TRACKS[0]!;
    const analyzed = analyzeTrack(track);
    const klLayout = buildTrackLayout(analyzed.layout);
    const scene = buildVisualScene(analyzed.layout, "height");
    const paths = buildVisualLanePaths(klLayout, scene);
    for (const path of paths) {
      if (path.points.length === 0) continue;
      const sampled = sampleVisualPath(path, path.length / 2);
      expect(sampled).not.toBeNull();
      expect(Number.isFinite(sampled!.x)).toBe(true);
      expect(Number.isFinite(sampled!.y)).toBe(true);
    }
  });
});
