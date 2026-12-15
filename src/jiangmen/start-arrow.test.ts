import { describe, expect, it } from "vitest";
import { clipRoadToArrow, startArrow } from "./start-arrow";
import type { KLPoint } from "./types";

type Point = KLPoint & { x: number; y: number };

const point = (x: number, y: number, z = 0): Point => ({ x, y, z });

const square: Point[] = [point(0, 0), point(10, 0), point(10, 10), point(0, 10)];

describe("起跑线箭头", () => {
  it("入口边界缺失或退化时返回空箭头，不抛异常", () => {
    expect(startArrow({ boundaries: [] })).toEqual({ outline: [], pieces: [] });
    expect(startArrow({ boundaries: [[]] })).toEqual({ outline: [], pieces: [] });
    expect(startArrow({ boundaries: [[point(0, 0)], [point(1, 1)]] })).toEqual({ outline: [], pieces: [] });
  });

  it("裁剪箭头顶点不足或非有限时返回空多边形", () => {
    const road = [point(-5, -5), point(5, -5), point(5, 5), point(-5, 5)];
    expect(clipRoadToArrow(road, [])).toEqual([]);
    expect(clipRoadToArrow(road, [point(0, 0), point(10, 10)])).toEqual([]);
    expect(clipRoadToArrow(road, [point(0, 0), point(10, 0), point(Number.NaN, 10)])).toEqual([]);
  });

  it("按入口与出口边界线性映射箭头轮廓和分片，并插值高度", () => {
    const arrow = startArrow({
      boundaries: [
        [point(0, 0, 0), point(10, 0, 10)],
        [point(0, 10, 20), point(10, 10, 30)],
      ],
    });

    expect(arrow.outline).toHaveLength(7);
    expect(arrow.pieces.map((piece) => piece.length)).toEqual([4, 3]);
    expect(arrow.outline[0]!.x).toBeCloseTo(0);
    expect(arrow.outline[0]!.y).toBeCloseTo(3.4);
    expect(arrow.outline[0]!.z).toBeCloseTo(6.8);
    expect(arrow.outline[3]).toEqual(point(10, 5, 20));
  });

  it("裁剪完全位于箭头内的路面时保持顶点不变", () => {
    const road = [point(2, 2, 5), point(8, 2, 5), point(8, 8, 5), point(2, 8, 5)];
    expect(clipRoadToArrow(road, square)).toEqual(road);
  });

  it("裁剪完全位于箭头外的路面时返回空数组", () => {
    const road = [point(20, 20), point(30, 20), point(30, 30), point(20, 30)];
    expect(clipRoadToArrow(road, square)).toEqual([]);
  });

  it("跨越箭头边界时裁出交集并插值高度", () => {
    const road = [point(-5, -5, 0), point(5, -5, 10), point(5, 5, 20), point(-5, 5, 30)];
    const clipped = clipRoadToArrow(road, square);

    expect(clipped).toEqual([point(0, 0, 15), point(5, 0, 15), point(5, 5, 20), point(0, 5, 25)]);
  });

  it("箭头顶点顺序反向时裁剪结果保持一致", () => {
    const road = [point(-5, -5), point(5, -5), point(5, 5), point(-5, 5)];
    const clockwise = [point(0, 0), point(0, 10), point(10, 10), point(10, 0)];
    expect(clipRoadToArrow(road, clockwise)).toEqual(clipRoadToArrow(road, square));
  });
});
