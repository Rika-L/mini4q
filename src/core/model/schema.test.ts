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

  it("拒绝自由位姿中的非有限坐标与朝向", () => {
    const base = createTrack({ startDefId: "start" });
    for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      const source = createPiece("straight-full");
      for (const free of [
        { x: bad, y: 0, heading: 0 },
        { x: 0, y: bad, heading: 0 },
        { x: 0, y: 0, heading: bad },
      ]) {
        expect(trackSchema.safeParse({ ...base, pieces: [{ ...source, free }] }).success).toBe(false);
      }
    }
  });
});

describe("控制字符校验", () => {
  it("拒绝含换行的赛道名称", () => {
    const base = createTrack();
    expect(trackSchema.safeParse({ ...base, name: "赛道\n第二行" }).success).toBe(false);
  });

  it("拒绝孤立代理项但接受合法 emoji", () => {
    const base = createTrack();
    expect(trackSchema.safeParse({ ...base, name: "赛\uD800道" }).success).toBe(false);
    expect(trackSchema.safeParse({ ...base, name: "赛道😀" }).success).toBe(true);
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

  it("拒绝原型图与来源字段的危险协议", () => {
    const base = createTrack();
    for (const field of ["prototypeImage", "prototypeSource"] as const) {
      for (const url of ["javascript:alert(1)", "data:text/html,x", "vbscript:msgbox", "file:///C:/x"]) {
        expect(trackSchema.safeParse({ ...base, [field]: url }).success).toBe(false);
      }
    }
  });

  it("相对路径与 http(s) 的原型资源仍通过校验", () => {
    const base = createTrack();
    expect(trackSchema.safeParse({ ...base, prototypeImage: "/builtin-tracks/original-neon-orbit.png" }).success).toBe(true);
    expect(trackSchema.safeParse({ ...base, prototypeSource: "https://example.com/track" }).success).toBe(true);
  });

  it("正常中文名称通过校验", () => {
    const base = createTrack();
    expect(trackSchema.safeParse({ ...base, name: "星轨杯 · 霓虹回廊" }).success).toBe(true);
  });
});
