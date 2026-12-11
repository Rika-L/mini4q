import { describe, expect, it } from "vitest";
import { buildTrackLayout } from "./adapter";
import { difficultyLabelText } from "./visual-layout";
import { analyzeTrack } from "@/core/geom/validate";
import { createPiece, createTrack } from "@/core/model/factory";
import type { Track } from "@/core/model/types";

function localBaTrack(startCount: number): Track {
  const base = createTrack({ now: new Date("2026-12-08T00:00:00Z") });
  const pieces = [
    createPiece("start", { uid: "start-0", free: { x: 0, y: 0, heading: 0 } }),
    createPiece("small-ab", { uid: "ba" }),
  ];
  for (let i = 1; i < startCount; i += 1) {
    pieces.push(createPiece("start", { uid: `start-${i}`, free: { x: 400 + i * 100, y: 100 * i, heading: 0 } }));
  }
  return { ...base, pieces };
}

describe("多起点 A/B 路面标注", () => {
  it("单个起点时给出 local-small-ba 的 A/B 标注", () => {
    const core = analyzeTrack(localBaTrack(1));
    const kl = buildTrackLayout(core.layout);
    const ba = kl.modules.find((module) => module.catalogId === "local-small-ba")!;
    expect(difficultyLabelText(kl, ba)).toBe("A");
  });

  it("多个起点时仍给出 local-small-ba 的 A/B 标注", () => {
    const core = analyzeTrack(localBaTrack(3));
    const kl = buildTrackLayout(core.layout);
    const ba = kl.modules.find((module) => module.catalogId === "local-small-ba")!;
    expect(difficultyLabelText(kl, ba)).toBe("A");
  });

  it("连续同类模块根据起点方向交替 A/B", () => {
    const base = createTrack({ now: new Date("2026-12-08T00:00:00Z") });
    const track: Track = {
      ...base,
      pieces: [
        createPiece("start", { uid: "start-0", free: { x: 0, y: 0, heading: 0 } }),
        createPiece("small-ab", { uid: "ba-1" }),
        createPiece("small-ab", { uid: "ba-2" }),
        createPiece("start", { uid: "start-1", free: { x: 500, y: 300, heading: 0 } }),
      ],
    };
    const kl = buildTrackLayout(analyzeTrack(track).layout);
    const first = kl.modules.find((module) => module.id === "ba-1")!;
    const second = kl.modules.find((module) => module.id === "ba-2")!;
    expect(difficultyLabelText(kl, first)).toBe("A");
    expect(difficultyLabelText(kl, second)).toBe("B");
  });
});
