import { describe, expect, it } from "vitest";
import { buildLayout } from "@/core/geom";
import { createPiece, createTrack } from "@/core/model/factory";
import { isPortConnected } from "@/core/geom";
import { drawJiangmenTrack2D } from "./jiangmen-2d";

function recordingContext() {
  const getImageDataCalls: number[][] = [];
  const gradient = { addColorStop() {} };
  const ctx = new Proxy({ canvas: { width: 800, height: 600 } }, {
    get(target, prop) {
      if (prop === "getImageData") return (...args: number[]) => {
        getImageDataCalls.push(args);
        return { data: new Uint8ClampedArray(Math.max(1, args[2] * args[3] * 4)), width: args[2], height: args[3] };
      };
      if (prop === "measureText") return () => ({ width: 10 });
      if (prop === "createLinearGradient" || prop === "createRadialGradient") return () => gradient;
      return () => {};
    },
    set() {
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
  return { ctx, getImageDataCalls };
}

describe("江门 2D 接缝混合", () => {
  it("端口坐标损坏时跳过接缝混合，不把非有限值传给像素采样", () => {
    const track = {
      ...createTrack(),
      pieces: ["start", "straight-full"].map((id, index) => createPiece(id, { uid: `piece-${index}` })),
    };
    const layout = buildLayout(track);
    const first = layout.pieces[0]!;
    const second = layout.pieces[1]!;
    const joined = isPortConnected(layout.pieces, 0, "exit") && isPortConnected(layout.pieces, 1, "entry");
    expect(joined).toBe(true);
    first.exit.x = Number.NaN;
    second.entry.y = Number.POSITIVE_INFINITY;
    const { ctx, getImageDataCalls } = recordingContext();

    expect(() => drawJiangmenTrack2D(ctx, layout, { scale: 1, x: 0, y: 0 }, { width: 800, height: 600 }, 1, {
      showGrid: false,
      colorMode: "height",
    })).not.toThrow();
    expect(getImageDataCalls.every((args) => args.every(Number.isFinite))).toBe(true);
  });

  it("端口容器缺失时跳过接缝混合，不让绘制抛 TypeError", () => {
    const track = {
      ...createTrack(),
      pieces: ["start", "straight-full"].map((id, index) => createPiece(id, { uid: `piece-${index}` })),
    };
    const layout = buildLayout(track);
    const first = layout.pieces[0]!;
    const second = layout.pieces[1]!;
    const joined = isPortConnected(layout.pieces, 0, "exit") && isPortConnected(layout.pieces, 1, "entry");
    expect(joined).toBe(true);
    first.exit = null as never;
    second.entry = undefined as never;
    const { ctx } = recordingContext();

    expect(() => drawJiangmenTrack2D(ctx, layout, { scale: 1, x: 0, y: 0 }, { width: 800, height: 600 }, 1, {
      showGrid: false,
      colorMode: "height",
    })).not.toThrow();
  });
});
