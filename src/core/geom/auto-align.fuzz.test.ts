import { expect, it } from "vitest";
import { createPiece, createTrack } from "../model/factory";
import type { Track } from "../model/types";
import { autoAlignTrack, findMisalignments } from "./auto-align";
import { buildLayout } from "./layout";

function rng(seed: number) {
  let state = seed;
  return () => ((state = (state * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
}

/**
 * 一键对齐必须在一轮里修完所有可修接缝。
 * 固定种子覆盖「近端修好后缝被推到下游」「同一缝双向报告」「多个自由模块交错」等组合，
 * 防止再次出现点一次仍残留、需要连点多次的情况。
 */
it("随机错位的顺序拼接赛道一次对齐后没有可修接缝残留", () => {
  let residual = 0;
  for (let seed = 1; seed <= 300; seed++) {
    const rand = rng(seed);
    const count = 3 + Math.floor(rand() * 4);
    const pieces = [createPiece("start")];
    for (let i = 1; i < count; i++) {
      pieces.push(
        createPiece("straight-full", {
          free: {
            x: 60 * i + (rand() - 0.5) * 60,
            y: (rand() - 0.5) * 40,
            heading: (rand() - 0.5) * 40,
          },
        }),
      );
    }
    const input: Track = { ...createTrack(), pieces };
    if (findMisalignments(buildLayout(input)).length === 0) continue;
    const result = autoAlignTrack(input);
    if (findMisalignments(buildLayout(result.track)).length > 0) residual += 1;
  }
  expect(residual).toBe(0);
});
