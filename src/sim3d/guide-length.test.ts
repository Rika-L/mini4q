import { describe, expect, it } from "vitest";
import { BUILTIN_TRACKS } from "@/core/builtin-tracks";
import { analyzeTrack } from "@/core/geom";
import { buildTrackLayout } from "@/jiangmen/adapter";
import { buildGuide } from "./guide";

describe("guide 路径长度", () => {
  it("内置赛道的中间车道有非零长度", () => {
    for (const track of BUILTIN_TRACKS) {
      const layout = buildTrackLayout(analyzeTrack(track).layout);
      const guide = buildGuide(layout);
      console.log(track.name, "points", guide.samples.length, "total", guide.total.toFixed(2));
      expect(guide.samples.length).toBeGreaterThan(1);
      expect(guide.total).toBeGreaterThan(0.5);
    }
  });
});
