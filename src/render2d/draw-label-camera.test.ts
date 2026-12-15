import { describe, expect, it } from "vitest";
import { BUILTIN_TRACKS } from "@/core/builtin-tracks";
import { buildLayout } from "@/core/geom";
import { drawTrack } from "./draw";

function recordingContext() {
  const texts: string[] = [];
  const target: Record<string, unknown> = { canvas: { width: 1000, height: 700 } };
  const ctx = new Proxy(target, {
    get(_target, prop) {
      if (prop === "fillText") return (text: string) => { texts.push(text); };
      if (prop === "measureText") return (text: string) => ({ width: text.length * 6 });
      if (prop === "createLinearGradient" || prop === "createRadialGradient") return () => ({ addColorStop() {} });
      return () => {};
    },
    set() {
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
  return { ctx, texts };
}

describe("难点标签在非有限相机中心下仍可见", () => {
  it("赛道包围盒损坏且相机中心非有限时仍绘制难点标签", () => {
    const layout = buildLayout(BUILTIN_TRACKS[0]!);
    const challenge = layout.pieces.find((piece) => piece.def?.challenge);
    expect(challenge?.def).toBeDefined();
    layout.stats.bounds = { ...layout.stats.bounds, maxX: Number.NEGATIVE_INFINITY, maxY: Number.NEGATIVE_INFINITY };

    const { ctx, texts } = recordingContext();
    expect(() => drawTrack(ctx, layout, { scale: 1, x: Number.NaN, y: Number.POSITIVE_INFINITY }, { width: 1000, height: 700 }, 1, {
      showGrid: false,
      showLabels: true,
    })).not.toThrow();

    expect(texts).toContain(challenge!.def!.name);
  });
});
