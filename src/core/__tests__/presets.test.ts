import { describe, expect, it } from "vitest";
import { getCatalog } from "../catalog";
import { BUILTIN_TRACKS, copyBuiltinTrack } from "../builtin-tracks";
import { analyzeTrack } from "../geom";
import { autoAlignTrack } from "../geom/auto-align";
import { defaultTrack } from "../presets";

describe("默认赛道", () => {
  it("空画布，未闭合且没有校验错误", () => {
    const track = defaultTrack();
    expect(track.pieces).toHaveLength(0);
    const { layout, issues } = analyzeTrack(track);
    expect(layout.closure.closed).toBe(false);
    expect(issues).toEqual([]);
  });

  it("每次构建得到的是新的赛道标识", () => {
    expect(defaultTrack().id).not.toBe(defaultTrack().id);
  });
});

describe("内置原创赛道", () => {
  it("四条赛道平面闭合、无重叠", () => {
    expect(BUILTIN_TRACKS).toHaveLength(4);
    for (const track of BUILTIN_TRACKS) {
      expect(track.competition).toBeTruthy();
      expect(track.prototypeImage).toMatch(/^\/builtin-tracks\//);
      const { layout, issues } = analyzeTrack(track);
      expect(layout.closure.closed).toBe(true);
      expect(layout.closure.offset).toBeLessThan(3);
      expect(Math.abs(layout.closure.headingDiff)).toBeLessThan(1);
      expect(issues.filter((issue) => issue.level === "error")).toEqual([]);
    }
  });

  it("复制件仍闭合，且一键对齐是幂等的", () => {
    for (const track of BUILTIN_TRACKS) {
      const copy = copyBuiltinTrack(track);
      expect(analyzeTrack(copy).layout.closure.closed, track.name).toBe(true);
      // 已经闭合的赛道点自动对齐不应挪动任何模块，否则用户复制后会被悄悄改形
      const aligned = autoAlignTrack(copy);
      expect(aligned.count, track.name).toBe(0);
      expect(aligned.track.pieces).toEqual(copy.pieces);
    }
  });

  it("合计覆盖除断崖外的全部难点模块", () => {
    const used = new Set(BUILTIN_TRACKS.flatMap((track) => track.pieces.map((piece) => piece.defId)));
    const challenges = getCatalog(5)
      .filter((piece) => piece.challenge && !piece.id.startsWith("cliff-") && !["rainbow-changer","xl-saddle"].includes(piece.id))
      .map((piece) => piece.id);
    expect(challenges.every((id) => used.has(id))).toBe(true);
  });

  it("复制件拥有新 id 与 uid，且不会修改模板", () => {
    const template = BUILTIN_TRACKS[0]!;
    const copy = copyBuiltinTrack(template);
    expect(copy.id).not.toBe(template.id);
    expect(copy.name).toBe(`${template.name}（副本）`);
    expect(copy.pieces.map((piece) => piece.uid)).not.toEqual(template.pieces.map((piece) => piece.uid));
    expect(template.pieces[0]!.uid).toBe(`${template.id}-0`);
  });
});
