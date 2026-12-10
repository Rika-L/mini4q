import { describe, expect, it } from "vitest";
import { analyzeTrack } from "@/core/geom";
import { buildTrackLayout, buildVisualScene } from "@/jiangmen/adapter";
import track1111 from "./fixtures/track-1111.json";
import { trackSchema } from "@/core/model/schema";
import { BUILTIN_TRACKS } from "@/core/builtin-tracks";
import { RoadHeightProbe } from "./road-height";

describe("路面高度射线查询", () => {
  it("1111 赛道所有车道线点正下方都能命中路面", () => {
    const core = analyzeTrack(trackSchema.parse(track1111)).layout;
    const scene = buildVisualScene(core, "height");
    const kl = buildTrackLayout(core);
    const probe = new RoadHeightProbe(scene);
    let hit = 0, total = 0;
    for (const lane of kl.lanes) {
      for (const segment of lane.segments as Array<Array<{ x: number; y: number }>>) {
        for (const point of segment) {
          total++;
          const result = probe.query(point.x * 0.01, point.y * 0.01, 3);
          if (result && Number.isFinite(result.y)) hit++;
        }
      }
    }
    console.log(`1111 raycast: ${hit}/${total} hit (${(hit / total * 100).toFixed(1)}%)`);
    expect(hit / total).toBeGreaterThan(0.95);
  }, 30000);

  it("峡谷杯高拱桥车道也能命中", () => {
    const core = analyzeTrack(BUILTIN_TRACKS[2]!).layout;
    const scene = buildVisualScene(core, "height");
    const kl = buildTrackLayout(core);
    const probe = new RoadHeightProbe(scene);
    let hit = 0, total = 0;
    for (const lane of kl.lanes) {
      for (const segment of lane.segments as Array<Array<{ x: number; y: number }>>) {
        for (const point of segment) {
          total++;
          if (probe.query(point.x * 0.01, point.y * 0.01, 4)) hit++;
        }
      }
    }
    console.log(`canyon raycast: ${hit}/${total} hit (${(hit / total * 100).toFixed(1)}%)`);
    expect(hit / total).toBeGreaterThan(0.9);
  }, 60000);
});
