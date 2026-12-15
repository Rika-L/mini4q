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

  it("同一场景重复绘制复用缓存几何", async () => {
    const geometry = await import("./visual-geometry");
    const def = getPieceDef("bank-30")!;
    const scene = buildVisualScene(buildPiecePreviewLayout(def));
    const buildSpy = vi.spyOn(geometry, "buildVisualGeometry");
    const makeContext = () => ({
      setTransform: vi.fn(),
      fillRect: vi.fn(),
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      closePath: vi.fn(),
      fill: vi.fn(),
      fillStyle: "",
    }) as unknown as CanvasRenderingContext2D;

    expect(drawVisualIsometric(makeContext(), scene, 200, 160, 1)).toBe(true);
    expect(buildSpy).toHaveBeenCalledTimes(1);
    const firstMoveTo = vi.fn();
    const secondContext = makeContext();
    (secondContext as unknown as { moveTo: typeof firstMoveTo }).moveTo = firstMoveTo;
    expect(drawVisualIsometric(secondContext, scene, 320, 200, 2)).toBe(true);
    expect(firstMoveTo).toHaveBeenCalled();
    // 场景的几何与投影派生数据都按同一个 scene 对象缓存，尺寸变化不应重复构建。
    expect(buildSpy).toHaveBeenCalledTimes(1);
    buildSpy.mockRestore();
  });

  it("空场景不会触碰画布", () => {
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

    expect(drawVisualIsometric(ctx, scene, 0, 160, 1)).toBe(false);
    expect(ctx.setTransform).not.toHaveBeenCalled();
    expect(ctx.fillRect).not.toHaveBeenCalled();
    expect(ctx.moveTo).not.toHaveBeenCalled();
  });

  it("畸形场景对象返回 false 而不抛错，也不触碰画布", () => {
    for (const bad of [null, undefined, 42, "scene"]) {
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
      expect(() => drawVisualIsometric(ctx, bad as never, 200, 160, 1)).not.toThrow();
      expect(drawVisualIsometric(ctx, bad as never, 200, 160, 1)).toBe(false);
      expect(ctx.setTransform).not.toHaveBeenCalled();
      expect(ctx.fillRect).not.toHaveBeenCalled();
      expect(ctx.moveTo).not.toHaveBeenCalled();
    }
  });
});
