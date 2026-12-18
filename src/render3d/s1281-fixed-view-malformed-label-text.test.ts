import { describe, expect, it } from "vitest";
import { drawFixedView } from "./fixed-view";

function ctx(): CanvasRenderingContext2D {
  return new Proxy({}, {
    get(_t, key) { return () => ({ width: 10 }); },
    set() { return true; },
  }) as unknown as CanvasRenderingContext2D;
}

const face = { type: "road", color: "#fff", pieceUid: "p", points: [[0,0,0],[1,0,0],[1,0,1],[0,0,1]] };

function trackWith(label: unknown) {
  return { faces: [face], labels: [label], archUids: new Set(), bounds: { minX: 0, maxX: 1, minZ: 0, maxZ: 1, maxY: 0 } } as never;
}

describe("S1281 fixed-view malformed label text", () => {
  it("does not throw when a label text toString getter throws", () => {
    const label = new Proxy({ text: "x", anchor: [0, 0, 0], pieceUid: "p" }, {
      get(target, key) {
        if (key === "text") return { toString() { throw new Error("bad toString"); } };
        return (target as Record<string, unknown>)[key as string];
      },
    });
    expect(() => drawFixedView(ctx(), trackWith(label), { width: 100, height: 100, dpr: 1 }, { selectedUid: null, showLabels: true })).not.toThrow();
  });

  it("still draws ordinary labels", () => {
    const label = { text: "普通", anchor: [0, 0, 0], pieceUid: "p" };
    expect(() => drawFixedView(ctx(), trackWith(label), { width: 100, height: 100, dpr: 1 }, { selectedUid: null, showLabels: true })).not.toThrow();
  });

  it("falls back for symbol text", () => {
    const label = { text: Symbol("bad"), anchor: [0, 0, 0], pieceUid: "p" };
    expect(() => drawFixedView(ctx(), trackWith(label), { width: 100, height: 100, dpr: 1 }, { selectedUid: null, showLabels: true })).not.toThrow();
  });
});
