import { describe, expect, it } from "vitest";
import { drawFixedView, type Viewport } from "./fixed-view";

function recordingContext() {
  const calls: unknown[][] = [];
  const target: Record<string, unknown> = {};
  const ctx = new Proxy(target, {
    get(_target, prop) {
      if (prop === "measureText") return (text: string) => {
        calls.push(["measureText", text]);
        return { width: text.length * 6 };
      };
      return (...args: unknown[]) => { calls.push([prop, ...args]); };
    },
    set(_target, prop, value) { calls.push(["set:" + String(prop), value]); return true; },
  }) as unknown as CanvasRenderingContext2D;
  return { ctx, calls };
}

const viewport: Viewport = { width: 320, height: 240, dpr: 1 };

function draw(labels: unknown[]): unknown[][] {
  const { ctx, calls } = recordingContext();
  drawFixedView(ctx, {
    faces: [{ type: "road", color: "#fff", pieceUid: "p", points: [[0,0,0],[1,0,0],[1,0,1],[0,0,1]] }],
    labels: labels as never,
    archUids: new Set(),
    bounds: { minX: 0, maxX: 1, minZ: 0, maxZ: 1, maxY: 0 },
  }, viewport, { selectedUid: null, showLabels: true });
  return calls;
}

function leaderEnds(calls: unknown[][]): number[] {
  const ends: number[] = [];
  for (let index = 0; index < calls.length; index++) {
    const call = calls[index]!;
    if (call[0] !== "set:strokeStyle" || call[1] !== "#7dd3fc") continue;
    const line = calls[index + 4];
    if (line?.[0] === "lineTo") ends.push(line[2] as number);
  }
  return ends;
}

describe("S1070 fixed-view label lift", () => {
  it("does not spend an alternating height on a malformed label", () => {
    const withMalformed = draw([
      { pieceUid: "a", text: "A", anchor: [0,0,0] },
      null,
      { pieceUid: "b", text: "B", anchor: [0,0,0] },
    ]);
    const consecutive = draw([
      { pieceUid: "a", text: "A", anchor: [0,0,0] },
      { pieceUid: "b", text: "B", anchor: [0,0,0] },
    ]);
    expect(leaderEnds(withMalformed)).toEqual(leaderEnds(consecutive));
  });
});
