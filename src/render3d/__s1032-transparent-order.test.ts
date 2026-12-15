import { describe, expect, it, vi } from "vitest";
import type { KLVisualScene } from "@/jiangmen/types";
import { drawVisualIsometric } from "./visual-isometric";

function makeScene(): KLVisualScene {
  const points = [
    { x: 0, y: 0, z: 1 },
    { x: 100, y: 0, z: 1 },
    { x: 100, y: 100, z: 1 },
  ];
  return {
    faces: [
      { type: "drop-face", color: "rgba(255,0,0,0.5)", points },
      { type: "seam-cover", color: "#00ff00", paintLayer: 2, points },
    ],
    lines: [],
    ground: [],
    supports: [],
    labels: [],
    difficultyLabels: [],
    roadPrints: [],
    bounds: { minX: 0, maxX: 100, minY: 0, maxY: 100 },
    extents: {},
    moduleCount: 1,
    crossings: [],
    cliffCuts: [],
  } as KLVisualScene;
}

describe("S1032 transparent draw order", () => {
  it("draws opaque layered faces before transparent drop faces", () => {
    const filledColors: string[] = [];
    const ctx = {
      setTransform: vi.fn(),
      fillRect: vi.fn(),
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      closePath: vi.fn(),
      fill: vi.fn(() => filledColors.push(String(ctx.fillStyle))),
      fillStyle: "",
    } as unknown as CanvasRenderingContext2D;
    expect(drawVisualIsometric(ctx, makeScene(), 200, 160, 1)).toBe(true);
    expect(filledColors).toEqual(["rgb(0, 255, 0)", "rgba(255, 0, 0, 0.5)"]);
  });
});
