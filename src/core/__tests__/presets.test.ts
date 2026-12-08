import { describe, expect, it } from "vitest";
import { analyzeTrack } from "../geom";
import { defaultTrack } from "../presets";

describe("默认赛道", () => {
  it("只有起点，未闭合且没有校验错误", () => {
    const track = defaultTrack();
    expect(track.pieces).toHaveLength(1);
    const { layout, issues } = analyzeTrack(track);
    expect(layout.closure.closed).toBe(false);
    expect(issues.filter((issue) => issue.level === "error")).toEqual([]);
  });

  it("每次构建得到的是新的赛道标识", () => {
    expect(defaultTrack().id).not.toBe(defaultTrack().id);
  });
});
