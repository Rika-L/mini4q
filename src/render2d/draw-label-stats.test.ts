import { describe, expect, it } from "vitest";
import { BUILTIN_TRACKS } from "@/core/builtin-tracks";
import { buildLayout } from "@/core/geom";
import { drawTrack } from "./draw";

function recordingContext() {
  const ctx = new Proxy(
    { canvas: { width: 800, height: 600 }, font: "" },
    {
      get(target, prop) {
        if (prop === "measureText") return (text: string) => ({ width: text.length * 6 });
        if (prop === "createLinearGradient" || prop === "createRadialGradient") {
          return () => ({ addColorStop() {} });
        }
        return (target as Record<string, unknown>)[prop as string] ?? (() => {});
      },
      set(target, prop, value) {
        (target as Record<string, unknown>)[prop as string] = value;
        return true;
      },
    },
  ) as unknown as CanvasRenderingContext2D;
  return ctx;
}

describe("drawTrack 难点标注防御损坏的赛道统计", () => {
  it("统计或包围盒容器损坏时跳过标注绘制，不让画布渲染抛错", () => {
    const layout = buildLayout(BUILTIN_TRACKS[0]!);
    for (const stats of [null, { ...layout.stats, bounds: null }]) {
      const corrupted = { ...layout, stats } as never;
      expect(() => drawTrack(recordingContext(), corrupted, { scale: 1, x: 0, y: 0 }, { width: 800, height: 600 }, 1, {
        showGrid: false,
        showLabels: true,
      })).not.toThrow();
    }
  });
});
