import { describe, expect, it } from "vitest";
import { createPiece, createTrack } from "../model/factory";
import type { Track } from "../model/types";
import { buildLayout, CLOSE_TOLERANCE, TRACK_WIDTH } from "../geom/layout";

const near = (a: number, b: number, eps = 1e-6) => expect(Math.abs(a - b)).toBeLessThanOrEqual(eps);

/**
 * 「起点 + 一条全长直道」是一条边，其余三条边各是「两条全长直道 + 90° 弯道」，
 * 最后再用一个弯道接回起点：每条边的直道都是 240 cm，加上两端弯道各 60 cm，
 * 中心线正方形边长 360 cm，再加上赛道宽度后占地 420 cm
 */
function rectangle(): Track {
  const base = createTrack({ now: new Date("2026-12-08T00:00:00Z") });
  const side = [createPiece("corner-90"), createPiece("straight-full"), createPiece("straight-full")];
  return {
    ...base,
    pieces: [createPiece("start"), createPiece("straight-full"), ...side, ...side, ...side, createPiece("corner-90")],
  };
}

describe("模块摆放", () => {
  it("矩形赛道可以闭合", () => {
    const layout = buildLayout(rectangle());
    expect(layout.closure.closed).toBe(true);
    expect(layout.closure.offset).toBeLessThanOrEqual(CLOSE_TOLERANCE.position);
    expect(Math.abs(layout.closure.headingDiff)).toBeLessThanOrEqual(CLOSE_TOLERANCE.heading);
  });

  it("占地是包含赛道宽度的外接矩形", () => {
    const layout = buildLayout(rectangle());
    near(layout.stats.footprint.w, 420);
    near(layout.stats.footprint.h, 420);
  });

  it("总长度按官方圈长累加", () => {
    const layout = buildLayout(rectangle());
    // 起点和 7 条全长直道各 6 m，4 个弯道各 4.92 m
    near(layout.stats.totalLength, 8 * 6 + 4 * 4.92);
    near(layout.stats.centerlineLength, 8 * 120 + 4 * 94.2);
    expect(layout.stats.pieceCount).toBe(12);
  });

  it("统计难点模块和估算模块的数量", () => {
    const base = createTrack();
    const track: Track = { ...base, pieces: [createPiece("start"), createPiece("dragonback"), createPiece("corner-90")] };
    const stats = buildLayout(track).stats;
    expect(stats.challengeCount).toBe(1);
    expect(stats.estimatedPieces).toBe(1);
    near(stats.maxHeight, 75);
  });

  it("镜像弯道向右转", () => {
    const base = createTrack();
    const track: Track = { ...base, pieces: [createPiece("start"), createPiece("corner-90", { flip: true })] };
    const last = buildLayout(track).pieces[1];
    near(last.exit.x, 180);
    near(last.exit.y, -60);
    near(last.exit.heading, -90);
  });

  it("附加转角作用在模块入口", () => {
    const base = createTrack();
    const track: Track = { ...base, pieces: [createPiece("start"), createPiece("straight-full", { turn: 90 })] };
    const last = buildLayout(track).pieces[1];
    near(last.entry.heading, 90);
    near(last.exit.x, 120);
    near(last.exit.y, 120);
    near(last.exit.heading, 90);
  });

  it("缺少一个弯道时赛道不闭合，并给出偏差量", () => {
    const base = createTrack();
    const track: Track = {
      ...base,
      pieces: [createPiece("start"), createPiece("straight-full"), createPiece("corner-90"), createPiece("straight-full")],
    };
    const { closure } = buildLayout(track);
    expect(closure.closed).toBe(false);
    near(closure.offset, Math.hypot(300, 180));
    near(closure.headingDiff, 90);
  });

  it("断崖落到地面后高度归零", () => {
    const base = createTrack();
    const track: Track = {
      ...base,
      pieces: [createPiece("start"), createPiece("slope-full-up"), createPiece("cliff-ground")],
    };
    const last = buildLayout(track).pieces[2];
    near(last.entry.z, 75);
    near(last.exit.z, 0);
  });

  it("目录中不存在的模块按零长度处理", () => {
    const base = createTrack();
    const track: Track = { ...base, pieces: [createPiece("start"), createPiece("no-such-piece"), createPiece("straight-half")] };
    const layout = buildLayout(track);
    expect(layout.pieces[1].def).toBeUndefined();
    expect(layout.pieces[1].samples.outline).toHaveLength(0);
    near(layout.pieces[2].entry.x, 120);
  });

  it("换道器把后续模块整体横移", () => {
    const base = createTrack();
    const track: Track = { ...base, pieces: [createPiece("start"), createPiece("lane-changer"), createPiece("straight-full")] };
    const last = buildLayout(track).pieces[2];
    near(last.entry.y, 12);
    near(last.entry.heading, 0);
  });

  it("不同轨数的赛道宽度不同", () => {
    expect(TRACK_WIDTH[5]).toBe(60);
    expect(TRACK_WIDTH[3]).toBe(36);
  });
});
