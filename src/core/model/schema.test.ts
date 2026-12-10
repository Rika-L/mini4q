import { describe, expect, it } from "vitest";
import { createTrack, createPiece } from "./factory";
import { trackSchema } from "./schema";

describe("赛道数据校验", () => {
  it("拒绝重复的模块标识", () => {
    const base = createTrack({ startDefId: "start" });
    const dup = { ...base, pieces: [base.pieces[0]!, { ...base.pieces[0]! }] };
    expect(trackSchema.safeParse(dup).success).toBe(false);
  });

  it("正常赛道通过校验", () => {
    const base = createTrack({ startDefId: "start" });
    const track = { ...base, pieces: [base.pieces[0]!, createPiece("straight-full")] };
    expect(trackSchema.safeParse(track).success).toBe(true);
  });
});

describe("控制字符校验", () => {
  it("拒绝含换行的赛道名称", () => {
    const base = createTrack();
    expect(trackSchema.safeParse({ ...base, name: "赛道\n第二行" }).success).toBe(false);
  });

  it("拒绝含控制字符的模块标识", () => {
    const base = createTrack({ startDefId: "start" });
    expect(trackSchema.safeParse({ ...base, pieces: [{ ...base.pieces[0]!, uid: "a\tb" }] }).success).toBe(false);
  });

  it("拒绝含控制字符的赛事、圈长与原型说明字段", () => {
    const base = createTrack();
    for (const field of ["competition", "officialLength", "prototypeImage", "prototypeSource"] as const) {
      expect(trackSchema.safeParse({ ...base, [field]: "含\n换行" }).success).toBe(false);
    }
  });

  it("正常中文名称通过校验", () => {
    const base = createTrack();
    expect(trackSchema.safeParse({ ...base, name: "星轨杯 · 霓虹回廊" }).success).toBe(true);
  });
});
