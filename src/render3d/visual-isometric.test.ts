import { describe, expect, it, vi } from "vitest";
import { buildPiecePreviewLayout } from "@/core/piece-preview";
import { getPieceDef } from "@/core/catalog";
import { buildVisualScene } from "@/jiangmen/adapter";
import { drawVisualIsometric } from "./visual-isometric";

describe("drawVisualIsometric", () => {
  it("真实场景会画出三角面", () => {
    const def = getPieceDef("straight-full")!;
    const scene = buildVisualScene(buildPiecePreviewLayout(def));
    const ctx = {
      setTransform: vi.fn(),
      fillRect: vi.fn(),
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      closePath: vi.fn(),
      fill: vi.fn(),
      fillStyle: "",
    } as unknown as CanvasRenderingContext2D;

    const drawn = drawVisualIsometric(ctx, scene, 200, 160, 1);
    expect(drawn).toBe(true);
    expect(ctx.moveTo).toHaveBeenCalled();
    expect(ctx.fill).toHaveBeenCalled();
  });
});
