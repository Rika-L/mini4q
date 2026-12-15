import { describe, expect, it } from "vitest";
import { buildLayout } from "@/core/geom";
import { createTrack } from "@/core/model/factory";
import { drawJiangmenTrack2D } from "./jiangmen-2d";

function recordingContext() {
  const calls: Array<[string, ...unknown[]]> = [];
  const target: Record<string, unknown> = { canvas: { width: 800, height: 600 } };
  const gradient = { addColorStop() {} };
  return {
    calls,
    ctx: new Proxy(target, {
      get(_target, prop) {
        if (prop === "measureText") return (text: string) => ({ width: text.length * 6 });
        if (prop === "createLinearGradient" || prop === "createRadialGradient") return () => gradient;
        return (...args: unknown[]) => { calls.push([String(prop), ...args]); };
      },
      set(_target, prop, value) {
        calls.push([`set:${String(prop)}`, value]);
        return true;
      },
    }) as unknown as CanvasRenderingContext2D,
  };
}

describe("江门 2D 自定义网格", () => {
  it("网格线间距按厘米步长乘以相机缩放，不混入江门内部单位换算", () => {
    const layout = buildLayout(createTrack());
    const recorder = recordingContext();
    drawJiangmenTrack2D(recorder.ctx, layout, { scale: 2, x: 10, y: 0 }, { width: 800, height: 600 }, 1, {
      showGrid: true,
      gridStep: 10,
      colorMode: "family",
    });

    const verticalLines = recorder.calls
      .filter((call) => call[0] === "moveTo" && call[2] === 0)
      .map((call) => call[1] as number);
    expect(verticalLines.length).toBeGreaterThan(1);
    expect(verticalLines[1]! - verticalLines[0]!).toBeCloseTo(20, 6);
    // 相机中心对应世界 x=10cm -> 屏幕 x=400px，是 20px 网格的整数倍，网格线必须落在中心。
    expect(verticalLines).toContain(400.5);
  });
});
