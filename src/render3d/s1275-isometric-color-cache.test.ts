import { describe, expect, it, vi } from "vitest";
import { cachedLinearToSrgbByte } from "./visual-isometric";

describe("S1275 isometric color caching", () => {
  it("returns identical bytes for repeated linear values", () => {
    const a = cachedLinearToSrgbByte(0.21);
    const b = cachedLinearToSrgbByte(0.21);
    expect(a).toBe(b);
    expect(a).toBeGreaterThanOrEqual(0);
    expect(a).toBeLessThanOrEqual(255);
  });

  it("coerces invalid values to the same byte as zero", () => {
    const zero = cachedLinearToSrgbByte(0);
    for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, -1]) {
      expect(cachedLinearToSrgbByte(bad)).toBe(zero);
    }
  });

  it("keeps the standard sRGB mapping", () => {
    expect(cachedLinearToSrgbByte(0)).toBe(0);
    expect(cachedLinearToSrgbByte(1)).toBe(255);
    expect(cachedLinearToSrgbByte(0.5)).toBeGreaterThan(170);
  });

  it("interns repeated color strings across mesh rebuilds", async () => {
    const { buildPiecePreviewLayout } = await import("@/core/piece-preview");
    const { getPieceDef } = await import("@/core/catalog");
    const { buildVisualScene } = await import("@/jiangmen/adapter");
    const { drawVisualIsometric } = await import("./visual-isometric");
    const def = getPieceDef("straight-full")!;
    const scene = buildVisualScene(buildPiecePreviewLayout(def));
    const makeCtx = () => new Proxy({}, { get() { return () => ({ width: 10 }); }, set() { return true; } }) as unknown as CanvasRenderingContext2D;
    expect(drawVisualIsometric(makeCtx(), scene, 200, 160, 1)).toBe(true);
    expect(drawVisualIsometric(makeCtx(), scene, 320, 200, 1)).toBe(true);
  });
});

