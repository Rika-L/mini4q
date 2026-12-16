import { describe, expect, it } from "vitest";
import { distanceToPolyline, distanceToSegment, pointInPolygon, withinPolylineDistance } from "./polygon";
import type { Point } from "./sample";

const square: Point[] = [
  { x: 0, y: 0 },
  { x: 10, y: 0 },
  { x: 10, y: 10 },
  { x: 0, y: 10 },
];

describe("点在多边形内", () => {
  it("内部与外部正确区分", () => {
    expect(pointInPolygon({ x: 5, y: 5 }, square)).toBe(true);
    expect(pointInPolygon({ x: 15, y: 5 }, square)).toBe(false);
    expect(pointInPolygon({ x: 5, y: -1 }, square)).toBe(false);
  });

  it("凹多边形（L 形）内外正确区分", () => {
    // 去掉右上角的 L 形：水平臂 y∈[0,4]、垂直臂 x∈[0,4]
    const concave: Point[] = [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 4 },
      { x: 4, y: 4 },
      { x: 4, y: 10 },
      { x: 0, y: 10 },
    ];
    expect(pointInPolygon({ x: 2, y: 2 }, concave)).toBe(true);
    expect(pointInPolygon({ x: 8, y: 2 }, concave)).toBe(true);
    expect(pointInPolygon({ x: 2, y: 8 }, concave)).toBe(true);
    expect(pointInPolygon({ x: 8, y: 8 }, concave)).toBe(false);
  });

  it("少于三个顶点时返回 false", () => {
    expect(pointInPolygon({ x: 0, y: 0 }, [])).toBe(false);
    expect(pointInPolygon({ x: 0, y: 0 }, [{ x: 0, y: 0 }, { x: 1, y: 1 }])).toBe(false);
  });

  it("顶点未重复与首尾重复两种写法都支持", () => {
    const closed = [...square, square[0]!];
    expect(pointInPolygon({ x: 5, y: 5 }, closed)).toBe(true);
    expect(pointInPolygon({ x: 15, y: 5 }, closed)).toBe(false);
  });

  it("极大有限坐标的射线交点不会溢出成误判", () => {
    const max = Number.MAX_VALUE;
    const triangle: Point[] = [
      { x: -max, y: -max },
      { x: -max, y: -2 },
      { x: -2, y: -max },
    ];
    expect(pointInPolygon({ x: -3, y: -3 }, triangle)).toBe(true);
  });

  it("非有限坐标不会误判为落在多边形内", () => {
    for (const point of [
      { x: Number.NaN, y: 5 },
      { x: 5, y: Number.POSITIVE_INFINITY },
      { x: Number.NEGATIVE_INFINITY, y: 5 },
    ]) {
      expect(pointInPolygon(point, square)).toBe(false);
    }
    const broken = [...square.slice(0, 2), { x: Number.NaN, y: 10 }, square[3]!];
    expect(pointInPolygon({ x: 5, y: 5 }, broken)).toBe(false);
  });

  it("损坏的几何顶点不会抛异常", () => {
    const broken = [null, undefined, 42, "x", { x: 0, y: 0 }, { x: 10, y: 10 }] as unknown as Point[];
    expect(pointInPolygon({ x: 5, y: 5 }, broken)).toBe(false);
    expect(distanceToPolyline({ x: 5, y: 5 }, broken)).toBe(0);
    expect(withinPolylineDistance({ x: 5, y: 5 }, broken, 100)).toBe(true);
    expect(distanceToSegment({ x: 5, y: 5 }, null as never, { x: 10, y: 10 })).toBe(Infinity);
    expect(pointInPolygon(null as never, square)).toBe(false);
    expect(withinPolylineDistance(null as never, square, 100)).toBe(false);
  });

  it("损坏的容器不会抛异常", () => {
    for (const bad of [null, undefined, 42, "square", {}]) {
      expect(() => pointInPolygon({ x: 5, y: 5 }, bad as never)).not.toThrow();
      expect(pointInPolygon({ x: 5, y: 5 }, bad as never)).toBe(false);
      expect(() => distanceToPolyline({ x: 5, y: 5 }, bad as never)).not.toThrow();
      expect(distanceToPolyline({ x: 5, y: 5 }, bad as never)).toBe(Infinity);
      expect(() => withinPolylineDistance({ x: 5, y: 5 }, bad as never, 100)).not.toThrow();
      expect(withinPolylineDistance({ x: 5, y: 5 }, bad as never, 100)).toBe(false);
    }
  });
});

describe("点到线段距离", () => {
  const a: Point = { x: 0, y: 0 };
  const b: Point = { x: 10, y: 0 };

  it("垂足在线段内取垂直距离", () => {
    expect(distanceToSegment({ x: 5, y: 3 }, a, b)).toBe(3);
  });

  it("垂足在线段外取端点距离", () => {
    expect(distanceToSegment({ x: -4, y: 3 }, a, b)).toBe(5);
    expect(distanceToSegment({ x: 14, y: 3 }, a, b)).toBe(5);
  });

  it("重合端点按点距离处理", () => {
    expect(distanceToSegment({ x: 3, y: 4 }, a, a)).toBe(5);
  });

  it("斜线段上的投影", () => {
    const end: Point = { x: 3, y: 4 };
    expect(distanceToSegment({ x: 3, y: 0 }, a, end)).toBeCloseTo(2.4, 10);
  });
});

describe("点到折线距离", () => {
  const polyline: Point[] = [
    { x: 0, y: 0 },
    { x: 10, y: 0 },
    { x: 10, y: 10 },
  ];

  it("取所有线段中的最小值", () => {
    expect(distanceToPolyline({ x: 5, y: 2 }, polyline)).toBe(2);
    expect(distanceToPolyline({ x: 12, y: 5 }, polyline)).toBe(2);
    expect(distanceToPolyline({ x: 5, y: 8 }, polyline)).toBe(5);
  });

  it("单点折线与空折线", () => {
    expect(distanceToPolyline({ x: 3, y: 4 }, [{ x: 0, y: 0 }])).toBe(Infinity);
    expect(distanceToPolyline({ x: 3, y: 4 }, [])).toBe(Infinity);
  });
});

describe("withinPolylineDistance", () => {
  const polyline: Point[] = [
    { x: 0, y: 0 },
    { x: 10, y: 0 },
    { x: 10, y: 10 },
  ];

  it("与 distanceToPolyline 的阈值判定一致", () => {
    for (const range of [0, 1, 2, 5, 20]) {
      for (const point of [{ x: 5, y: 2 }, { x: 12, y: 5 }, { x: 5, y: 8 }, { x: -3, y: -4 }]) {
        expect(withinPolylineDistance(point, polyline, range)).toBe(distanceToPolyline(point, polyline) <= range);
      }
    }
  });

  it("单点折线与空折线返回 false", () => {
    expect(withinPolylineDistance({ x: 3, y: 4 }, [{ x: 0, y: 0 }], 100)).toBe(false);
    expect(withinPolylineDistance({ x: 3, y: 4 }, [], 100)).toBe(false);
  });

  it("负半径与距离判定保持一致", () => {
    for (const range of [-1, -0.1]) {
      for (const point of [{ x: 0, y: 0 }, { x: 5, y: 2 }]) {
        expect(withinPolylineDistance(point, polyline, range)).toBe(distanceToPolyline(point, polyline) <= range);
      }
    }
  });

  it("degenerate segment threshold matches distance comparison", () => {
    const degenerate: Point[] = [{ x: 3, y: 4 }, { x: 3, y: 4 }];
    const p: Point = { x: 6, y: 8 };
    const dist = distanceToPolyline(p, degenerate);
    expect(dist).toBe(distanceToSegment(p, degenerate[0]!, degenerate[1]!));
    for (const range of [dist - 0.01, dist, dist + 0.01]) {
      expect(withinPolylineDistance(p, degenerate, range)).toBe(dist <= range);
    }
  });

  it("non-finite coordinates produce infinity distances and never look nearby", () => {
    const point: Point = { x: 5, y: 5 };
    const bad: Point = { x: Number.NaN, y: 5 };
    const segmentCases: Array<[Point, Point, Point]> = [
      [{ x: Number.NaN, y: 5 }, { x: 0, y: 0 }, { x: 10, y: 0 }],
      [point, bad, { x: 10, y: 0 }],
      [point, { x: 0, y: 0 }, { x: 10, y: Number.POSITIVE_INFINITY }],
    ];
    for (const args of segmentCases) {
      expect(distanceToSegment(...args)).toBe(Infinity);
    }

    const broken = [
      { x: 0, y: 0 },
      bad,
      { x: 10, y: 10 },
    ];
    expect(distanceToPolyline(point, broken)).toBe(Infinity);
    expect(withinPolylineDistance(point, broken, 100)).toBe(false);

    const partlyBroken = [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      bad,
    ];
    expect(distanceToPolyline({ x: 5, y: 2 }, partlyBroken)).toBe(2);
  });

  it("extreme finite segments do not poison polyline distance with NaN", () => {
    const max = Number.MAX_VALUE;
    const a: Point = { x: -max, y: 0 };
    const b: Point = { x: max, y: 0 };
    const p: Point = { x: 0, y: 1 };
    expect(Number.isFinite(distanceToSegment(p, a, b))).toBe(true);

    const polyline = [a, b, { x: max, y: 10 }];
    expect(Number.isFinite(distanceToPolyline(p, polyline))).toBe(true);
    expect(withinPolylineDistance(p, polyline, 5)).toBe(true);
  });

  it("折线含非有限坐标时返回 false 而不污染距离判定", () => {
    const broken: Point[] = [
      { x: 0, y: 0 },
      { x: Number.NaN, y: 5 },
      { x: 10, y: 10 },
    ];
    expect(withinPolylineDistance({ x: 0, y: 0 }, broken, 100)).toBe(false);
    expect(withinPolylineDistance({ x: 10, y: 10 }, broken, 100)).toBe(false);
  });

  it("multi-segment exact thresholds match distance comparison", () => {
    const ranges = [0.5, 2, 3, 5, 10];
    const points: Point[] = [
      { x: -3, y: -4 },
      { x: 5, y: 3 },
      { x: 12, y: -1 },
      { x: 13, y: 5 },
    ];
    for (const point of points) {
      const dist = distanceToPolyline(point, polyline);
      for (const range of ranges) {
        expect(withinPolylineDistance(point, polyline, range)).toBe(dist <= range);
      }
    }
  });
});
