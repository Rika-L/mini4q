import { describe, expect, it } from "vitest";
import { drawFixedView, type Viewport } from "./fixed-view";
import type { TrackFaces } from "./geometry";

function recordingContext() {
  const calls: unknown[][] = [];
  const target: Record<string, unknown> = {};
  const ctx = new Proxy(target, {
    get(_target, prop) {
      if (prop === "measureText") return (text: string) => {
        calls.push(["measureText", text]);
        return { width: text.length * 6 };
      };
      return (...args: unknown[]) => {
        calls.push([prop, ...args]);
      };
    },
    set(_target, prop, value) {
      calls.push(["set:" + String(prop), value]);
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
  return { ctx, calls };
}

const viewport: Viewport = { width: 320, height: 240, dpr: 1 };

function trackWithLabel(text: string): TrackFaces {
  return {
    faces: [{
      type: "road",
      color: "#ffffff",
      pieceUid: "piece-0",
      points: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]],
    }],
    labels: [{ pieceUid: "piece-0", text, anchor: [0, 0, 0] }],
    archUids: new Set(),
    bounds: { minX: 0, maxX: 1, minZ: 0, maxZ: 1, maxY: 0 },
  };
}

describe("S1064 fixed-view label text", () => {
  it("renders a placeholder for whitespace-only labels instead of a blank bubble", () => {
    const result = recordingContext();
    drawFixedView(result.ctx, trackWithLabel("   "), viewport, { selectedUid: null, showLabels: true });

    expect(result.calls.some((call) => call[0] === "measureText" && call[1] === "标注")).toBe(true);
    expect(result.calls.some((call) => call[0] === "fillText" && call[1] === "标注")).toBe(true);
    expect(result.calls.some((call) => call[0] === "fillText" && call[1] === "   ")).toBe(false);
  });
});
