import { describe, expect, it } from "vitest";
import { drawFixedView, type Viewport } from "./fixed-view";
import type { Face, TrackFaces } from "./geometry";

function recordingContext(): CanvasRenderingContext2D {
  const target: Record<string, unknown> = {};
  return new Proxy(target, {
    get(cache, property) {
      if (property === "measureText") return (text: string) => ({ width: text.length * 6 });
      if (property in cache) return cache[property as string];
      return () => {};
    },
    set(cache, property, value) {
      cache[property as string] = value;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
}

const viewport: Viewport = { width: 320, height: 240, dpr: 1 };

function throwingEntity(property: string, fallback: Record<string, unknown>): Record<string, unknown> {
  return new Proxy(fallback, {
    get(target, key) {
      if (key === property) throw new Error(`bad ${property}`);
      return target[key as string];
    },
  });
}

function trackWith(entities: { faces?: Face[]; labels?: unknown[] }): TrackFaces {
  return {
    faces: entities.faces ?? [],
    labels: (entities.labels ?? []) as TrackFaces["labels"],
    archUids: new Set<string>(),
    bounds: { minX: 0, maxX: 1, minZ: 0, maxZ: 1, maxY: 0 },
  } as TrackFaces;
}

const validFace: Face = {
  type: "road",
  color: "#ffffff",
  pieceUid: "good",
  points: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]],
};

describe("S1218 fixed view malformed getters", () => {
  it("skips faces and labels whose property getters throw", () => {
    const badFace = throwingEntity("color", { ...validFace, pieceUid: "bad" }) as unknown as Face;
    const badLabel = throwingEntity("anchor", { pieceUid: "bad", text: "坏标注", anchor: [0, 0, 0] });
    const goodLabel = { pieceUid: "good", text: "好标注", anchor: [0, 0, 0] };
    const track = trackWith({
      faces: [validFace, badFace],
      labels: [badLabel, goodLabel],
    });
    const ctx = recordingContext();

    expect(() => drawFixedView(ctx, track, viewport, { selectedUid: null, showLabels: true })).not.toThrow();
  });
});
