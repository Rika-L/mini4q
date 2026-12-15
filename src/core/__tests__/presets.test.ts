import { describe, expect, it } from "vitest";
import { BUILTIN_TRACKS, copyBuiltinTrack } from "../builtin-tracks";
import { createPiece } from "../model/factory";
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

describe("内置测试赛道", () => {
  it("平面闭合、无重叠、无警告", () => {
    expect(BUILTIN_TRACKS).toHaveLength(1);
    for (const track of BUILTIN_TRACKS) {
      expect(track.competition).toBeTruthy();
      const { layout, issues } = analyzeTrack(track);
      expect(layout.closure.closed).toBe(true);
      expect(issues.filter((issue) => issue.level === "error")).toEqual([]);
      expect(issues.filter((issue) => issue.level === "warning")).toEqual([]);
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

  it("复制件拥有新 id 与 uid，且不会修改模板", () => {
    const template = BUILTIN_TRACKS[0]!;
    const copy = copyBuiltinTrack(template);
    expect(copy.id).not.toBe(template.id);
    expect(copy.name).toBe(`${template.name}（副本）`);
    expect(copy.pieces.map((piece) => piece.uid)).not.toEqual(template.pieces.map((piece) => piece.uid));
    expect(template.pieces[0]!.uid).toBe(`${template.id}-0`);
  });

  it("复制后自由位姿与模板不共享引用", () => {
    const template = BUILTIN_TRACKS[0]!;
    const copy = copyBuiltinTrack(template);
    for (let index = 0; index < copy.pieces.length; index++) {
      const original = template.pieces[index]!.free;
      const cloned = copy.pieces[index]!.free;
      if (!original || !cloned) continue;
      expect(cloned).not.toBe(original);
      cloned.x += 1;
      expect(template.pieces[index]!.free).toEqual(original);
    }
  });

  it("长名称赛道复制后不因副本后缀超出长度上限而抛错", () => {
    const template = {
      ...BUILTIN_TRACKS[0]!,
      name: "长".repeat(40),
    };
    expect(() => copyBuiltinTrack(template)).not.toThrow();
    const copy = copyBuiltinTrack(template);
    expect(copy.name.length).toBeLessThanOrEqual(40);
    expect(copy.name).toContain("副本");
  });

  it("falls back to a safe copy name when the template name is not a string", () => {
    const template = { ...BUILTIN_TRACKS[0]!, name: 123 as unknown as string };
    expect(() => copyBuiltinTrack(template)).not.toThrow();
    const copy = copyBuiltinTrack(template);
    expect(copy.name).toBe("（副本）");
    expect(copy.name.length).toBeLessThanOrEqual(40);
  });

  it("长名称在 emoji 代理对中间截断时复制仍不抛错且名称合法", () => {
    const template = {
      ...BUILTIN_TRACKS[0]!,
      name: "长".repeat(35) + "😀" + "测试",
    };
    expect(() => copyBuiltinTrack(template)).not.toThrow();
    const copy = copyBuiltinTrack(template);
    expect(copy.name.length).toBeLessThanOrEqual(40);
    expect(copy.name).toContain("副本");
    expect(copy.name).not.toMatch(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/);
  });

  it("falls back safely when a template carries corrupt piece fields", () => {
    const template = {
      ...BUILTIN_TRACKS[0]!,
      pieces: [
        createPiece("straight-full", {
          uid: "bad-piece",
          turn: Number.NaN,
          flip: "yes",
          reverse: 1,
          autoTurn: "no",
          free: { x: Number.POSITIVE_INFINITY, y: Number.NaN, heading: Number.NaN },
        } as never),
      ],
    };
    expect(() => copyBuiltinTrack(template)).not.toThrow();
    const copy = copyBuiltinTrack(template);
    expect(copy.pieces[0]).toMatchObject({
      turn: 0,
      flip: false,
      reverse: false,
      autoTurn: false,
      free: { x: 0, y: 0, heading: 0 },
    });
    expect(copy.pieces[0]!.uid).not.toBe("bad-piece");
    expect(template.pieces[0]!.uid).toBe("bad-piece");
  });
});
