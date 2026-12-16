import { describe, expect, it } from "vitest";
import type { HeightSpec } from "@/core/model/types";
import { fallbackProfileHeight, fallbackProfilePoints } from "./piece-glyph-utils";

function expectFinitePoints(height: HeightSpec): void {
  for (const coordinate of fallbackProfilePoints(height).split(" ")) {
    const [x, y] = coordinate.split(",").map(Number);
    expect(Number.isFinite(x), coordinate).toBe(true);
    expect(Number.isFinite(y), coordinate).toBe(true);
  }
}

describe("fallbackProfileHeight", () => {
  it("普通起伏保持原有缩放口径", () => {
    expect(fallbackProfileHeight({ kind: "flat" }, 0.4)).toBe(0);
    expect(fallbackProfileHeight({ kind: "slope", rise: 100 }, 1)).toBeCloseTo(0.6);
    expect(fallbackProfileHeight({ kind: "drop", height: 100 }, 0)).toBe(1.2);
    expect(fallbackProfileHeight({ kind: "wave", amplitude: 50, cycles: 1 }, 0.25)).toBeCloseTo(1);
  });

  it("非有限参数与采样回退为地面高度", () => {
    expect(fallbackProfileHeight({ kind: "slope", rise: Number.NaN }, 1)).toBe(0);
    expect(fallbackProfileHeight({ kind: "hump", height: 50, peaks: Number.POSITIVE_INFINITY }, 0.5)).toBe(0);
    expect(fallbackProfileHeight({ kind: "wave", amplitude: 50, cycles: Number.NaN }, 0.25)).toBe(0);
    expect(fallbackProfileHeight({ kind: "profile", samples: [0, Number.NaN, Number.POSITIVE_INFINITY] }, 0.5)).toBe(0);
  });

  it("少于两个采样时返回地面高度而不越界", () => {
    expect(fallbackProfileHeight({ kind: "profile", samples: [] }, 0.5)).toBe(0);
    expect(fallbackProfileHeight({ kind: "profile", samples: [10] }, 0.5)).toBe(0);
  });

  it("自定义剖面的采样容器损坏时按地面处理，不让缩略图渲染抛错", () => {
    for (const samples of [null, undefined, 42, { length: 3 }]) {
      expect(fallbackProfileHeight({ kind: "profile", samples } as never, 0.5)).toBe(0);
    }
  });

  it("有效采样仍按线性插值输出", () => {
    expect(fallbackProfileHeight({ kind: "profile", samples: [0, 100, 0] }, 0.5)).toBeCloseTo(1.4);
  });

  it("自定义剖面的越界比例钳制到端点，不外推出畸形高度", () => {
    const height = { kind: "profile" as const, samples: [0, 100, 0] };
    expect(fallbackProfileHeight(height, -3)).toBeCloseTo(fallbackProfileHeight(height, 0));
    expect(fallbackProfileHeight(height, 4)).toBeCloseTo(fallbackProfileHeight(height, 1));
  });
});

describe("fallbackProfilePoints", () => {
  it("非有限自定义起伏不会污染 polyline 坐标", () => {
    expectFinitePoints({ kind: "profile", samples: [0, Number.NaN, Number.POSITIVE_INFINITY] });
    expectFinitePoints({ kind: "wave", amplitude: 50, cycles: Number.NEGATIVE_INFINITY });
    expectFinitePoints({ kind: "hump", height: 50, peaks: Number.NaN });
  });

  it("损坏的采样容器生成的 polyline 坐标仍全部有限", () => {
    expectFinitePoints({ kind: "profile", samples: null } as never);
    expectFinitePoints({ kind: "profile", samples: 42 } as never);
  });

  it("点数固定为步数加一", () => {
    expect(fallbackProfilePoints({ kind: "flat" }, 4).split(" ")).toHaveLength(5);
  });

  it("clamps extreme finite step counts instead of allocating an invalid array", () => {
    let points: string[] | undefined;
    expect(() => {
      points = fallbackProfilePoints({ kind: "flat" }, Number.MAX_VALUE).split(" ");
    }).not.toThrow();
    expect(points!.length).toBeGreaterThan(0);
    expect(points!.length).toBeLessThanOrEqual(1025);
    expect(points!.every((point) => point.split(",").every((coordinate) => Number.isFinite(Number(coordinate))))).toBe(true);
  });
});
