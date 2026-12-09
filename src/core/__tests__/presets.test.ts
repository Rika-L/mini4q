import { describe, expect, it } from "vitest";
import { BUILTIN_TRACKS, copyBuiltinTrack } from "../builtin-tracks";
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

describe("内置赛事赛道", () => {
  it("提供四条带赛事标注的赛道", () => {
    expect(BUILTIN_TRACKS).toHaveLength(4);
    for (const track of BUILTIN_TRACKS) {
      expect(track.competition).toBeTruthy();
      expect(track.prototypeImage).toMatch(/^\/builtin-tracks\//);
      expect(track.prototypeSource).toMatch(/^https:\/\//);
      expect(track.pieces.length).toBeGreaterThan(10);
      const { issues } = analyzeTrack(track);
      expect(issues.filter((issue) => issue.level === "error")).toEqual([]);
    }
  });

  it("复制件拥有新 id 与 uid，且不会修改模板", () => {
    const template = BUILTIN_TRACKS[0]!;
    const copy = copyBuiltinTrack(template);
    expect(copy.id).not.toBe(template.id);
    expect(copy.name).toBe(`${template.name}（副本）`);
    expect(copy.competition).toBe(template.competition);
    expect(copy.pieces.map((piece) => piece.uid)).not.toEqual(template.pieces.map((piece) => piece.uid));
    expect(template.pieces[0]!.uid).toBe(`${template.id}-0`);
  });
});
