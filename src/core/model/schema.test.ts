import { describe, expect, it } from "vitest";
import { createTrack, createPiece } from "./factory";
import { trackSchema } from "./schema";

describe("赛道数据校验", () => {
  it("拒绝重复的模块标识", () => {
    const base = createTrack();
    const dup = { ...base, pieces: [base.pieces[0]!, { ...base.pieces[0]! }] };
    expect(trackSchema.safeParse(dup).success).toBe(false);
  });

  it("正常赛道通过校验", () => {
    const base = createTrack();
    const track = { ...base, pieces: [base.pieces[0]!, createPiece("straight-full")] };
    expect(trackSchema.safeParse(track).success).toBe(true);
  });
});
