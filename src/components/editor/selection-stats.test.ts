import { describe, expect, it } from "vitest";
import { analyzeTrack } from "@/core/geom";
import { createPiece, createTrack } from "@/core/model/factory";
import { computeSelectionStats, formatHeightMm, formatLapLength, formatSelectionTotalLap, pieceMaxHeight } from "./selection-stats";

function layout() {
  return analyzeTrack({ ...createTrack(), pieces: [createPiece("start"), createPiece("straight-full")] }).layout;
}

describe("多选统计", () => {
  it("汇总类别、难点、最高点与圈长", () => {
    const result = computeSelectionStats(layout(), [0, 1]);
    expect(result.categories.size).toBeGreaterThan(0);
    expect(result.totalLap).toBeGreaterThan(0);
    expect(Number.isFinite(result.maxHeight)).toBe(true);
  });

  it("非有限圈长与高度不污染统计", () => {
    const target = layout();
    const def = target.pieces[1]!.def!;
    target.pieces[1]!.def = { ...def, lapLength: Number.NaN };
    target.pieces[1]!.entry.z = Number.POSITIVE_INFINITY;
    target.pieces[1]!.samples.centerline[0]!.z = Number.NaN;
    const result = computeSelectionStats(target, [0, 1]);
    expect(Number.isFinite(result.totalLap)).toBe(true);
    expect(Number.isFinite(result.maxHeight)).toBe(true);
  });

  it("有限但极大的圈长累加溢出时保持统计有限", () => {
    const target = layout();
    const def = target.pieces[1]!.def!;
    target.pieces[0]!.def = { ...def, lapLength: Number.MAX_VALUE };
    target.pieces[1]!.def = { ...def, lapLength: Number.MAX_VALUE };
    const result = computeSelectionStats(target, [0, 1]);
    expect(Number.isFinite(result.totalLap)).toBe(true);
    expect(Number.isFinite(result.maxHeight)).toBe(true);
  });

  it("损坏的选区下标或模块容器不抛错，不让多选卡片渲染中断", () => {
    const target = layout();
    for (const badIndices of [null, undefined, 42, { length: 2 }]) {
      let result: ReturnType<typeof computeSelectionStats> | undefined;
      expect(() => { result = computeSelectionStats(target, badIndices as never); }).not.toThrow();
      expect(result).toBeDefined();
      expect(result!.categories.size).toBe(0);
      expect(result!.totalLap).toBe(0);
    }
    for (const badPieces of [null, undefined, 42]) {
      let result: ReturnType<typeof computeSelectionStats> | undefined;
      expect(() => { result = computeSelectionStats({ ...target, pieces: badPieces } as never, [0, 1]); }).not.toThrow();
      expect(result).toBeDefined();
      expect(result!.categories.size).toBe(0);
    }
  });
});

describe("pieceMaxHeight", () => {
  it("忽略非有限采样，取入口与有效中心线的最高值", () => {
    const piece = {
      entry: { z: 30 },
      samples: { centerline: [{ z: Number.NaN }, { z: 120 }, { z: Number.POSITIVE_INFINITY }, { z: 90 }] },
    } as never;
    expect(pieceMaxHeight(piece)).toBe(120);
  });

  it("入口高度非有限时按地面 0 起算，不返回 NaN", () => {
    const piece = {
      entry: { z: Number.NaN },
      samples: { centerline: [{ z: Number.NaN }, { z: Number.NEGATIVE_INFINITY }] },
    } as never;
    expect(pieceMaxHeight(piece)).toBe(0);
  });

  it("与朴素 reduce 不同，单个 NaN 采样不会让整块结果变成 NaN", () => {
    const centerline = [{ z: 50 }, { z: Number.NaN }, { z: 80 }];
    const piece = { entry: { z: 10 }, samples: { centerline } } as never;
    expect(centerline.reduce((max, sample) => Math.max(max, sample.z), 10)).toBeNaN();
    expect(pieceMaxHeight(piece)).toBe(80);
  });

  it("损坏的入口/中心线容器按地面处理，不让选区卡片渲染抛错", () => {
    expect(pieceMaxHeight({ entry: null, samples: { centerline: [{ z: 40 }] } } as never)).toBe(40);
    expect(pieceMaxHeight({ entry: { z: 10 }, samples: null } as never)).toBe(10);
    expect(pieceMaxHeight({ entry: { z: 10 }, samples: { centerline: 42 } } as never)).toBe(10);
    expect(pieceMaxHeight({ entry: { z: 10 }, samples: { centerline: [null, { z: 25 }] } } as never)).toBe(25);
  });
});

describe("formatHeightMm", () => {
  it("有限高度四舍五入到整数毫米", () => {
    expect(formatHeightMm(12.6)).toBe(13);
    expect(formatHeightMm(-12.6)).toBe(-13);
  });

  it("非有限高度回退到 0，不渲染 NaN/Infinity 文案", () => {
    for (const value of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      expect(formatHeightMm(value)).toBe(0);
    }
  });

  it("extreme finite height stays fixed-point without scientific notation", () => {
    expect(String(formatHeightMm(Number.MAX_VALUE))).not.toMatch(/e[+-]/i);
    expect(formatHeightMm(Number.MAX_VALUE)).toBe(1e15);
    expect(formatHeightMm(-Number.MAX_VALUE)).toBe(-1e15);
  });
});

describe("formatLapLength", () => {
  it("正常圈长保留两位小数", () => {
    expect(formatLapLength(12.345)).toBe("12.35");
  });

  it("非有限/非正值回退占位符，极大有限值保持定点格式", () => {
    for (const value of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, 0, -1]) {
      expect(formatLapLength(value)).toBe("—");
    }
    expect(formatLapLength(Number.MAX_VALUE)).not.toMatch(/e[+-]/i);
    expect(formatLapLength(Number.MAX_VALUE)).toBe("1000000000000000.00");
  });

  it("多选卡片的圈长合计使用稳定文案，不出现科学计数法", () => {
    // computeSelectionStats 会把溢出累计钳到 MAX_VALUE；旧的多选文案直接 toFixed(2)，会显示科学计数法。
    expect(formatSelectionTotalLap(Number.MAX_VALUE)).toBe("1000000000000000.00");
    expect(formatSelectionTotalLap(Number.MAX_VALUE)).not.toMatch(/e[+-]/i);
    for (const value of [Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(formatSelectionTotalLap(value)).toBe("—");
    }
    expect(formatSelectionTotalLap(9)).toBe("9.00");
  });
});
