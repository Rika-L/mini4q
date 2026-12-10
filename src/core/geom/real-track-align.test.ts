import { describe, expect, it } from "vitest";
import fixture from "./fixtures/track-1111.json";
import { buildLayout, checkClosure } from "./layout";
import { autoAlignTrack, findMisalignments } from "./auto-align";
import type { Track } from "../model/types";

const track1111 = fixture as unknown as Track;

describe("真实草稿 1111 的接缝", () => {
  it("镜像拼接的同类端不被误判为断缝", () => {
    const mis = findMisalignments(buildLayout(track1111));
    // 模块 6 的入口与模块 7 的入口通过 flip 对接（朝向差 180°），属于已接好；
    // 旧判定只认同向，会把它误报成 60cm 断缝，一键对齐时把整段赛道拉偏。
    expect(mis).toHaveLength(1);
    expect(mis[0]!.index).toBe(0);
    expect(mis[0]!.gap).toBeGreaterThan(2.9);
    expect(mis[0]!.gap).toBeLessThan(3.1);
  });

  it("一键对齐只修起点出口的缝，保持单环与其余接缝", () => {
    const result = autoAlignTrack(track1111);
    const layout = buildLayout(result.track);
    const closure = checkClosure(layout.pieces);
    expect(closure.closed).toBe(true);
    expect(closure.loops).toBe(1);
    // 起点出口与首段入口已精确贴合
    const start = layout.pieces.find((p) => p.piece.defId.startsWith("start"))!;
    const first = layout.pieces[0]!;
    expect(Math.hypot(start.exit.x - first.entry.x, start.exit.y - first.entry.y)).toBeLessThan(0.01);
  });
});
