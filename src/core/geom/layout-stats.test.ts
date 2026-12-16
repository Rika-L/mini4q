import { describe, expect, it } from "vitest";
import { getPieceDef } from "../catalog";
import { createPiece, createTrack } from "../model/factory";
import { buildLayout, computeTrackStats, TRACK_WIDTH } from "./layout";

describe("布局统计非法长度", () => {
  it("computeTrackStats 可从已有布局复算统计并保留有限值", () => {
    const track = { ...createTrack(), pieces: [createPiece("start")] };
    const layout = buildLayout(track);

    expect(computeTrackStats(track, layout.pieces, TRACK_WIDTH[5])).toEqual(layout.stats);
  });

  it("跳过非有限圈长与中心线长度，统计仍为有限值", () => {
    const track = { ...createTrack(), pieces: [createPiece("start")] };
    const def = getPieceDef("start")!;
    const badDef = { ...def, lapLength: Number.NaN, length: Number.POSITIVE_INFINITY };
    const layout = buildLayout(track, (id) => (id === "start" ? badDef : getPieceDef(id)));
    expect(Number.isFinite(layout.stats.totalLength)).toBe(true);
    expect(Number.isFinite(layout.stats.centerlineLength)).toBe(true);
  });

  it("极大有限长度累加后统计仍为有限值", () => {
    const track = { ...createTrack(), pieces: [createPiece("start"), createPiece("start-120")] };
    const huge = Number.MAX_VALUE / 2;
    const hugeDef = { ...getPieceDef("start")!, lapLength: huge, length: huge };
    const layout = buildLayout(track, (id) => (id === "start" ? hugeDef : getPieceDef(id)));
    expect(Number.isFinite(layout.stats.totalLength)).toBe(true);
    expect(Number.isFinite(layout.stats.centerlineLength)).toBe(true);
  });

  it("正常目录长度照常累计", () => {
    const track = { ...createTrack(), pieces: [createPiece("start")] };
    const layout = buildLayout(track);
    expect(layout.stats.totalLength).toBeCloseTo(getPieceDef("start")!.lapLength, 2);
  });

  it("高度剖面含非有限采样点时最高点仍为有限值", () => {
    const track = { ...createTrack(), pieces: [createPiece("start")] };
    const def = getPieceDef("start")!;
    const badDef = {
      ...def,
      height: { kind: "profile" as const, samples: [0, Number.POSITIVE_INFINITY, 0, 120] },
    };
    const layout = buildLayout(track, (id) => (id === "start" ? badDef : getPieceDef(id)));
    expect(Number.isFinite(layout.stats.maxHeight)).toBe(true);
    expect(layout.stats.maxHeight).toBe(120);
  });

  it("几何非法的模块不污染有效模块的外接框", () => {
    const track = {
      ...createTrack(),
      pieces: [createPiece("start"), createPiece("broken")],
    };
    const brokenDef = {
      ...getPieceDef("start")!,
      path: { kind: "line" as const, length: Number.NaN },
    };
    const layout = buildLayout(track, (id) => (id === "broken" ? brokenDef : getPieceDef(id)));
    const bounds = layout.stats.bounds;
    for (const value of [bounds.minX, bounds.maxX, bounds.minY, bounds.maxY]) {
      expect(Number.isFinite(value)).toBe(true);
    }
    expect(layout.stats.footprint.w).toBeGreaterThan(0);
    expect(layout.stats.footprint.h).toBeGreaterThan(0);
  });

  it("一侧坐标全部非有限时外接框回退到有效场地", () => {
    const track = {
      ...createTrack(),
      pieces: [createPiece("straight-full", { free: { x: 120, y: Number.NaN, heading: 0 } })],
    };
    const layout = buildLayout(track);
    const bounds = layout.stats.bounds;
    for (const value of [bounds.minX, bounds.maxX, bounds.minY, bounds.maxY]) {
      expect(Number.isFinite(value)).toBe(true);
    }
    expect(layout.stats.footprint.h).toBeGreaterThan(0);
  });

  it("坐标溢出导致极值边界非法时回退到有效场地", () => {
    const base = getPieceDef("straight-full")!;
    const def = { ...base, path: { kind: "line" as const, length: Number.MAX_VALUE } };
    const track = {
      ...createTrack(),
      pieces: [createPiece("straight-full", { free: { x: Number.MAX_VALUE, y: 0, heading: 0 } })],
    };
    const layout = buildLayout(track, (id) => (id === "straight-full" ? def : getPieceDef(id)));
    for (const value of Object.values(layout.stats.bounds)) {
      expect(Number.isFinite(value)).toBe(true);
    }
    expect(Number.isFinite(layout.stats.footprint.w)).toBe(true);
    expect(Number.isFinite(layout.stats.footprint.h)).toBe(true);
    expect(layout.stats.footprint.w).toBeGreaterThan(0);
    expect(layout.stats.footprint.h).toBeGreaterThan(0);
  });

  it("有限但相距极远的边界不会算出 Infinity 占地尺寸", () => {
    const track = {
      ...createTrack(),
      pieces: [
        createPiece("straight-full", { free: { x: -Number.MAX_VALUE, y: -Number.MAX_VALUE, heading: 0 } }),
        createPiece("straight-full", { free: { x: Number.MAX_VALUE, y: Number.MAX_VALUE, heading: 0 } }),
      ],
    };
    const layout = buildLayout(track);
    for (const value of Object.values(layout.stats.bounds)) {
      expect(Number.isFinite(value)).toBe(true);
    }
    expect(Number.isFinite(layout.stats.footprint.w)).toBe(true);
    expect(Number.isFinite(layout.stats.footprint.h)).toBe(true);
  });

  it("自由坐标含 NaN/Infinity 时布局入口与采样保持有限", () => {
    for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      const track = {
        ...createTrack(),
        pieces: [createPiece("start", { free: { x: 120, y: bad, heading: 0 } })],
      };
      const piece = buildLayout(track).pieces[0]!;
      for (const pose of [piece.entry, piece.exit]) {
        expect(Number.isFinite(pose.x)).toBe(true);
        expect(Number.isFinite(pose.y)).toBe(true);
        expect(Number.isFinite(pose.heading)).toBe(true);
      }
      for (const sample of piece.samples.centerline) {
        expect(Number.isFinite(sample.x)).toBe(true);
        expect(Number.isFinite(sample.y)).toBe(true);
      }
      for (const bound of Object.values(piece.bounds)) {
        expect(Number.isFinite(bound)).toBe(true);
      }
    }
  });

  it("非法轨数回退到默认五轨宽度，统计保持有限", () => {
    for (const rails of [0, 4, Number.NaN, "5"] as unknown as number[]) {
      const track = {
        ...createTrack(),
        rails,
        pieces: [createPiece("start")],
      };
      const layout = buildLayout(track as Parameters<typeof buildLayout>[0]);
      expect(layout.trackWidth).toBe(TRACK_WIDTH[5]);
      for (const value of Object.values(layout.stats.bounds)) {
        expect(Number.isFinite(value)).toBe(true);
      }
      expect(Number.isFinite(layout.stats.footprint.w)).toBe(true);
      expect(Number.isFinite(layout.stats.footprint.h)).toBe(true);
    }
  });

  it("空赛道配合非法轨数仍回退到默认场地", () => {
    for (const rails of [0, 4, Number.NaN, "5"] as unknown as number[]) {
      const track = { ...createTrack(), rails, pieces: [] };
      const layout = buildLayout(track as Parameters<typeof buildLayout>[0]);
      expect(layout.trackWidth).toBe(TRACK_WIDTH[5]);
      expect(layout.stats.bounds).toEqual({
        minX: -TRACK_WIDTH[5] / 2,
        maxX: TRACK_WIDTH[5] / 2,
        minY: -TRACK_WIDTH[5] / 2,
        maxY: TRACK_WIDTH[5] / 2,
      });
      expect(layout.stats.footprint).toEqual({ w: TRACK_WIDTH[5], h: TRACK_WIDTH[5] });
    }
  });
});
