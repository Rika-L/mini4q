import { describe, expect, it } from "vitest";
import { analyzeTrack } from "../geom";
import { TRACK_PRESETS, defaultTrack } from "../presets";

describe("内置赛道", () => {
  it("默认赛道是示例矩形赛道，并且闭合", () => {
    const track = defaultTrack();
    expect(track.name).toBe(TRACK_PRESETS[0].name);
    const { layout, issues } = analyzeTrack(track);
    expect(layout.closure.closed).toBe(true);
    expect(layout.stats.footprint.w).toBeCloseTo(420, 0);
    expect(layout.stats.footprint.h).toBeCloseTo(420, 0);
    expect(issues.filter((issue) => issue.level === "error")).toEqual([]);
  });

  it("每次构建得到的是新的赛道标识", () => {
    expect(defaultTrack().id).not.toBe(defaultTrack().id);
  });
});
