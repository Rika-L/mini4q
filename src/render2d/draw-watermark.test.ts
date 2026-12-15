import { describe, expect, it } from "vitest";
import { buildLayout } from "@/core/geom";
import { createTrack } from "@/core/model/factory";
import { drawTrack } from "./draw";

function recordingContext() {
  const texts: Array<{ text: string; x: number; y: number }> = [];
  const target: Record<string, unknown> = { canvas: { width: 800, height: 600 } };
  const ctx = new Proxy(target, {
    get(_target, prop) {
      if (prop === "fillText") return (text: string, x: number, y: number) => texts.push({ text, x, y });
      if (prop === "createLinearGradient" || prop === "createRadialGradient") return () => ({ addColorStop() {} });
      return () => {};
    },
    set() {
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
  return { ctx, texts };
}

describe("drawTrack 水印坐标有限性", () => {
  const layout = buildLayout(createTrack());
  const camera = { scale: 1, x: 0, y: 0 };

  it("视口宽高非有限时仍把水印画在有限坐标", () => {
    for (const size of [
      { width: Number.NaN, height: 600 },
      { width: 800, height: Number.POSITIVE_INFINITY },
    ]) {
      const { ctx, texts } = recordingContext();
      expect(() => drawTrack(ctx, layout, camera, size, 1, {
        showGrid: false,
        showLabels: false,
        watermark: "水印",
      })).not.toThrow();
      const watermark = texts.find((entry) => entry.text === "水印");
      expect(watermark).toBeDefined();
      expect(Number.isFinite(watermark!.x)).toBe(true);
      expect(Number.isFinite(watermark!.y)).toBe(true);
    }
  });
});
