import { describe, expect, it } from "vitest";
import { createPiece, createTrack } from "../model/factory";
import { buildLayout } from "./layout";
import { distanceToPolyline, pointInPolygon } from "./polygon";
import { pickPiece } from "./pick";

function layoutOf(...ids: string[]) {
  const track = createTrack();
  return buildLayout({ ...track, pieces: ids.map((id) => createPiece(id)) });
}

const square: { x: number; y: number }[] = [
  { x: 0, y: 0 },
  { x: 10, y: 0 },
  { x: 10, y: 10 },
  { x: 0, y: 10 },
];

describe("pointInPolygon", () => {
  it("判断点是否在多边形内", () => {
    expect(pointInPolygon({ x: 5, y: 5 }, square)).toBe(true);
    expect(pointInPolygon({ x: 15, y: 5 }, square)).toBe(false);
    expect(pointInPolygon({ x: -1, y: -1 }, square)).toBe(false);
  });

  it("支持凹多边形", () => {
    const l: typeof square = [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 4 },
      { x: 4, y: 4 },
      { x: 4, y: 10 },
      { x: 0, y: 10 },
    ];
    expect(pointInPolygon({ x: 2, y: 8 }, l)).toBe(true);
    expect(pointInPolygon({ x: 8, y: 8 }, l)).toBe(false);
  });
});

describe("distanceToPolyline", () => {
  it("计算点到折线的最近距离", () => {
    const line = [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 10 },
    ];
    expect(distanceToPolyline({ x: 5, y: 3 }, line)).toBe(3);
    expect(distanceToPolyline({ x: 12, y: 5 }, line)).toBe(2);
    expect(distanceToPolyline({ x: -3, y: -4 }, line)).toBe(5);
  });
});

describe("pickPiece", () => {
  it("点落在模块上时返回该模块", () => {
    const layout = layoutOf("start", "straight-full");
    const hit = pickPiece(layout, { x: 120, y: 10 });
    expect(hit?.piece.defId).toBe("straight-full");
    expect(hit?.index).toBe(1);
  });

  it("点落在空处时返回 null", () => {
    expect(pickPiece(layoutOf("start", "straight-full"), { x: 60, y: 200 })).toBeNull();
  });

  it("弯道内侧的空白区域不算命中", () => {
    const layout = layoutOf("start", "corner-90");
    // 90° 弯道占用 90 × 90 的角地，弯道中心（60, 60）附近是空的
    expect(pickPiece(layout, { x: 60, y: 62 }, { tolerance: 0 })).toBeNull();
  });

  it("容差范围内的点击也算命中", () => {
    const layout = layoutOf("start", "straight-full");
    expect(pickPiece(layout, { x: 30, y: 36 }, { tolerance: 0 })).toBeNull();
    expect(pickPiece(layout, { x: 30, y: 36 }, { tolerance: 8 })?.piece.defId).toBe("start");
  });

  it("非法容差按零处理，不吞掉所有命中", () => {
    const layout = layoutOf("start", "straight-full");
    const point = { x: 120, y: 10 };
    for (const tolerance of [Number.NaN, Number.POSITIVE_INFINITY, -1]) {
      expect(pickPiece(layout, point, { tolerance })?.piece.defId).toBe("straight-full");
    }
  });

  it("非有限指针坐标不命中任何模块", () => {
    const layout = layoutOf("start", "straight-full");
    for (const point of [
      { x: Number.NaN, y: 10 },
      { x: 120, y: Number.POSITIVE_INFINITY },
      { x: Number.NEGATIVE_INFINITY, y: Number.NEGATIVE_INFINITY },
    ]) {
      expect(pickPiece(layout, point)).toBeNull();
    }
  });

  it("损坏的采样容器不会让拾取抛异常", () => {
    const layout = layoutOf("start", "straight-full");
    const piece = layout.pieces[1]!;
    const samples = piece.samples as unknown as Record<string, unknown>;
    samples.outline = null;
    expect(() => pickPiece(layout, { x: 120, y: 10 })).not.toThrow();
    expect(pickPiece(layout, { x: 120, y: 10 })).toBeNull();

    samples.outline = [];
    samples.centerline = null;
    expect(() => pickPiece(layout, { x: 120, y: 10 })).not.toThrow();
    expect(pickPiece(layout, { x: 120, y: 10 }, { tolerance: 1000 })?.piece.uid).not.toBe(piece.piece.uid);
  });

  it("包围盒缺失或非有限时仍按轮廓精确拾取，不让读取包围盒抛异常", () => {
    const layout = layoutOf("start", "straight-full");
    const piece = layout.pieces[1]!;
    const target = { x: 120, y: 10 };
    const original = piece.bounds;
    for (const bounds of [undefined, null, { minX: Number.NaN, maxX: 200, minY: -20, maxY: 20 }]) {
      piece.bounds = bounds as never;
      expect(() => pickPiece(layout, target)).not.toThrow();
      expect(pickPiece(layout, target)?.piece.uid).toBe(piece.piece.uid);
    }
    piece.bounds = original;
  });

  it("模块重叠时优先返回序列中靠后的模块", () => {
    const layout = layoutOf("start", "straight-full", "straight-full");
    // 第二条直道接在第一条后面，起点处只有第一条
    expect(pickPiece(layout, { x: 120, y: 0 })?.index).toBe(1);
  });

  it("损坏的轨道宽度或缺省选项不会让容差拾取失效或抛错", () => {
    const layout = layoutOf("start", "straight-full");
    const point = { x: 30, y: 36 };
    const tolerance = 8;
    const normal = pickPiece(layout, point, { tolerance });
    expect(normal?.piece.defId).toBe("start");

    for (const width of [Number.NaN, Number.POSITIVE_INFINITY, undefined]) {
      layout.trackWidth = width as never;
      expect(() => pickPiece(layout, point, { tolerance })).not.toThrow();
      expect(pickPiece(layout, point, { tolerance })?.piece.uid).toBe(normal?.piece.uid);
    }

    layout.trackWidth = 59;
    expect(() => pickPiece(layout, point, null as never)).not.toThrow();
    expect(pickPiece(layout, point, null as never)).toBeNull();
  });
});
