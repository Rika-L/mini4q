import { describe, expect, it } from "vitest";
import { buildLayout } from "@/core/geom";
import { createTrack } from "@/core/model/factory";
import { drawTrack } from "./draw";

function recordingContext() {
  const arcs: Array<[number, number, number]> = [];
  const target: Record<string, unknown> = { canvas: { width: 800, height: 600 } };
  const ctx = new Proxy(target, {
    get(_target, prop) {
      if (prop === "arc") return (x: number, y: number, radius: number) => arcs.push([x, y, radius]);
      if (prop === "createLinearGradient" || prop === "createRadialGradient") return () => ({ addColorStop() {} });
      return () => {};
    },
    set() {
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
  return { ctx, arcs };
}

describe("drawTrack 吸附提示有限性", () => {
  const layout = buildLayout(createTrack());
  const camera = { scale: 1, x: 0, y: 0 };
  const size = { width: 800, height: 600 };

  it("跳过非有限吸附点与提示点，仍绘制有效点", () => {
    const { ctx, arcs } = recordingContext();
    expect(() => drawTrack(ctx, layout, camera, size, 1, {
      showGrid: false,
      showLabels: false,
      snapPoints: [
        { x: Number.NaN, y: 0 },
        { x: 10, y: 20 },
        { x: 0, y: Number.POSITIVE_INFINITY },
        { x: -5, y: Number.NEGATIVE_INFINITY },
      ],
      snapHints: [
        { x: 30, y: 40 },
        { x: Number.NEGATIVE_INFINITY, y: 0 },
      ],
    })).not.toThrow();

    // 每个有效吸附点画两个圆，每个有效提示点画一个圆；坐标必须保持有限。
    expect(arcs).toHaveLength(3);
    for (const [x, y] of arcs) {
      expect(Number.isFinite(x)).toBe(true);
      expect(Number.isFinite(y)).toBe(true);
    }
  });

  it("单个非有限吸附点回退到不绘制，不与有效提示点冲突", () => {
    const { ctx, arcs } = recordingContext();
    drawTrack(ctx, layout, camera, size, 1, {
      showGrid: false,
      showLabels: false,
      snapPoint: { x: Number.NaN, y: 5 },
      snapHints: [{ x: 10, y: 20 }],
    });
    expect(arcs).toHaveLength(1);
    expect(arcs[0]).toEqual([410, 320, 11]);
  });

  it("吸附点数组全部损坏时仍使用单个有效吸附点兜底", () => {
    const { ctx, arcs } = recordingContext();
    drawTrack(ctx, layout, camera, size, 1, {
      showGrid: false,
      showLabels: false,
      snapPoints: [
        { x: Number.NaN, y: 0 },
        { x: 0, y: Number.POSITIVE_INFINITY },
      ],
      snapPoint: { x: 10, y: 20 },
    });
    // 有效单点应画两个实心态，提示点为空；若兜底失效则一个圆都不会画。
    expect(arcs).toHaveLength(2);
    expect(arcs[0]).toEqual([410, 320, 13]);
    expect(arcs[1]).toEqual([410, 320, 4]);
  });

  it("吸附点与提示点容器损坏时安全降级，仍绘制有效单点", () => {
    const { ctx, arcs } = recordingContext();
    expect(() => drawTrack(ctx, layout, camera, size, 1, {
      showGrid: false,
      showLabels: false,
      snapPoints: { length: 1 } as never,
      snapHints: null as never,
      snapPoint: { x: 10, y: 20 },
    })).not.toThrow();
    expect(arcs).toHaveLength(2);
    expect(arcs[0]).toEqual([410, 320, 13]);
    expect(arcs[1]).toEqual([410, 320, 4]);
  });

  it("数组中的损坏点对象被跳过，不与有效提示点冲突", () => {
    const { ctx, arcs } = recordingContext();
    drawTrack(ctx, layout, camera, size, 1, {
      showGrid: false,
      showLabels: false,
      snapPoints: [null as never, { x: 10, y: 20 }, undefined as never],
      snapHints: [{ x: 10, y: 20 }, { x: 30, y: 40 }],
    });
    expect(arcs).toHaveLength(3);
    expect(arcs[0]).toEqual([410, 320, 13]);
    expect(arcs[1]).toEqual([410, 320, 4]);
    expect(arcs[2]).toEqual([430, 340, 11]);
  });
});
