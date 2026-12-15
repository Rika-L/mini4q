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
      if (prop === "createLinearGradient" || prop === "createRadialGradient") {
        return () => ({ addColorStop() {} });
      }
      return () => {};
    },
    set() {
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
  return { ctx, texts };
}

describe("难点标签在非有限赛道包围盒下仍可见", () => {
  it("包围盒残缺时标签仍被绘制，不因外方向变成 Infinity 而被丢弃", () => {
    const layout = buildLayout(BUILTIN_TRACKS[0]!);
    const challenge = layout.pieces.find((piece) => piece.def?.challenge);
    expect(challenge?.def).toBeDefined();

    // 模拟 core/computeStats 只校验 minX/maxY 而漏掉 maxX 的情况：
    // 此时中心 X 变成 -Infinity，outward.x 也变成 Infinity，标签会被 layoutLabels 跳过。
    layout.stats.bounds = { ...layout.stats.bounds, maxX: Number.NEGATIVE_INFINITY };

    const { ctx, texts } = recordingContext();
    drawTrack(ctx, layout, { scale: 1, x: 0, y: 0 }, { width: 1000, height: 700 }, 1, {
      showGrid: false,
      showLabels: true,
    });

    expect(texts).toContain(challenge!.def!.name);
  });
});
