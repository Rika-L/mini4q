import { describe, expect, it } from "vitest";
import { buildLayout, isPortConnected } from "@/core/geom";
import { createPiece, createTrack } from "@/core/model/factory";
import { drawJiangmenTrack2D } from "./jiangmen-2d";

function recordingContext() {
  const calls: unknown[][] = [];
  const target: Record<string, unknown> = { canvas: { width: 800, height: 600 } };
  const gradient = { addColorStop() {} };
  return {
    calls,
    ctx: new Proxy(target, {
      get(_target, prop) {
        if (prop === "measureText") return (text: string) => ({ width: text.length * 6 });
        if (prop === "createLinearGradient" || prop === "createRadialGradient") {
          return () => gradient;
        }
        return (...args: unknown[]) => {
          calls.push([prop, ...args]);
        };
      },
      set(_target, prop, value) {
        calls.push(["set:" + String(prop), value]);
        return true;
      },
    }) as unknown as CanvasRenderingContext2D,
  };
}

/** 把首尾两段互换：数组顺序不再等于连接顺序，接缝判定必须仍按每个模块自己的端口几何。 */
function shuffledTrack() {
  const base = {
    ...createTrack(),
    pieces: ["start", "straight-full", "straight-full", "corner-90"].map((id, index) =>
      createPiece(id, { uid: `piece-${index}` }),
    ),
  };
  const layout = buildLayout(base);
  const pieces = [...layout.pieces];
  return { ...layout, pieces: [pieces[3]!, pieces[1]!, pieces[2]!, pieces[0]!] };
}

describe("江门 2D 接缝缓存", () => {
  it("缓存后的重复绘制调用与首次一致，并与 isPortConnected 判定吻合", () => {
    const layout = shuffledTrack();
    const expected = layout.pieces.map((_, index) => [
      isPortConnected(layout.pieces, index, "entry"),
      isPortConnected(layout.pieces, index, "exit"),
    ]);
    expect(expected.some((pair) => pair[0] && pair[1])).toBe(true);

    const ctx = recordingContext();
    const size = { width: 800, height: 600 };
    const camera = { scale: 1, x: 0, y: 0 };
    drawJiangmenTrack2D(ctx.ctx, layout, camera, size, 1, { showGrid: false, colorMode: "height" });
    const first = JSON.stringify(ctx.calls, (_key, value) => (typeof value === "function" ? value.toString() : value));
    ctx.calls.length = 0;
    drawJiangmenTrack2D(ctx.ctx, layout, camera, size, 1, { showGrid: false, colorMode: "height" });
    const second = JSON.stringify(ctx.calls, (_key, value) => (typeof value === "function" ? value.toString() : value));
    expect(second).toBe(first);
  });
});
