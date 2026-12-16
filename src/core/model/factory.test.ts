import { describe, expect, it } from "vitest";
import { createPiece, createTrack } from "./factory";
import { trackSchema } from "./schema";
import type { Piece } from "./types";

describe("赛道数据校验", () => {
  it("新建赛道是空画布并通过校验", () => {
    const track = createTrack({ now: new Date("2026-12-08T00:00:00Z") });
    expect(track.rails).toBe(5);
    expect(track.pieces).toHaveLength(0);
    expect(trackSchema.safeParse(track).success).toBe(true);
  });

  it("显式指定起点时新建一个起点模块", () => {
    const track = createTrack({ startDefId: "start" });
    expect(track.pieces).toHaveLength(1);
    expect(track.pieces[0].defId).toBe("start");
  });

  it("损坏的起点定义回退到空画布，不抛 ZodError", () => {
    for (const startDefId of [null, undefined, 42, "", {}, []] as unknown as string[]) {
      expect(() => createTrack({ startDefId })).not.toThrow();
      const track = createTrack({ startDefId });
      expect(track.pieces).toEqual([]);
      expect(trackSchema.safeParse(track).success).toBe(true);
    }
  });

  it("空画布赛道合法", () => {
    const track = createTrack();
    expect(trackSchema.safeParse({ ...track, pieces: [] }).success).toBe(true);
  });

  it("创建赛道时清理非法名称，不因控制字符抛错", () => {
    expect(createTrack({ name: "赛\n道\u200b" }).name).toBe("赛道");
    expect(createTrack({ name: "   " }).name).toBe("新建赛道");
  });

  it("falls back to the default name when the template name is not a string", () => {
    for (const name of [null, undefined, 123, {}, []] as unknown as string[]) {
      const track = createTrack({ name });
      expect(track.name).toBe("新建赛道");
      expect(trackSchema.safeParse(track).success).toBe(true);
    }
  });

  it("非法日期参数回退到当前时间，不抛 RangeError", () => {
    const track = createTrack({ now: new Date(Number.NaN) });
    expect(trackSchema.safeParse(track).success).toBe(true);
    expect(track.createdAt).toBe(track.updatedAt);
  });

  it("非法轨数回退到默认五轨，不抛 ZodError", () => {
    for (const rails of [0, 4, 6, Number.NaN, "5", null] as unknown[]) {
      expect(() => createTrack({ rails: rails as never })).not.toThrow();
      const track = createTrack({ rails: rails as never });
      expect(track.rails).toBe(5);
      expect(trackSchema.safeParse(track).success).toBe(true);
    }
    expect(createTrack({ rails: 3 }).rails).toBe(3);
  });

  it("非 Date 的时间参数回退到当前时间，不抛 TypeError", () => {
    for (const now of [null, 42, "2026-01-01", {}] as unknown as Date[]) {
      const fromOptions = createTrack({ now });
      expect(trackSchema.safeParse(fromOptions).success).toBe(true);
      expect(fromOptions.createdAt).toBe(fromOptions.updatedAt);
      const fromDirect = createTrack(now as never);
      expect(trackSchema.safeParse(fromDirect).success).toBe(true);
      expect(fromDirect.createdAt).toBe(fromDirect.updatedAt);
    }
  });

  it("非对象参数按缺省配置处理", () => {
    for (const options of [null, undefined, 42, "track"] as unknown as Parameters<typeof createTrack>[0][]) {
      const track = createTrack(options);
      expect(trackSchema.safeParse(track).success).toBe(true);
      expect(track.name).toBe("新建赛道");
      expect(track.pieces).toEqual([]);
    }
    for (const template of [null, undefined, 42, "piece"] as unknown as Partial<Piece>[]) {
      const piece = createPiece("straight-full", template);
      expect(trackSchema.safeParse({ ...createTrack(), pieces: [piece] }).success).toBe(true);
      expect(piece).toMatchObject({ defId: "straight-full", turn: 0, flip: false });
    }
  });

  it("轨数只能是 3 或 5", () => {
    const track = createTrack();
    expect(trackSchema.safeParse({ ...track, rails: 4 }).success).toBe(false);
    expect(trackSchema.safeParse({ ...track, rails: 3 }).success).toBe(true);
  });

  it("名称为空或超长的赛道不合法", () => {
    const track = createTrack();
    expect(trackSchema.safeParse({ ...track, name: "" }).success).toBe(false);
    expect(trackSchema.safeParse({ ...track, name: "x".repeat(41) }).success).toBe(false);
  });

  it("模块实例有唯一标识和默认转角", () => {
    const a = createPiece("straight-full");
    const b = createPiece("straight-full");
    expect(a.uid).not.toBe(b.uid);
    expect(a).toMatchObject({ defId: "straight-full", turn: 0, flip: false });
  });

  it("generates a valid uid when the template carries a corrupt one", () => {
    const corruptUids = [undefined, null, "", 123] as unknown as string[];
    for (const uid of corruptUids) {
      const piece = createPiece("straight-full", { uid, turn: 15 } as Partial<Piece>);
      expect(typeof piece.uid).toBe("string");
      expect(piece.uid.length).toBeGreaterThan(0);
      expect(piece.turn).toBe(15);
    }

    const explicit = createPiece("straight-full", { uid: "explicit-id", turn: 15 });
    expect(explicit.uid).toBe("explicit-id");
    expect(explicit.turn).toBe(15);
  });

  it("creates pieces with safe defaults when template flags are corrupt", () => {
    const corruptValues = [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, "15", null] as unknown as number[];
    for (const turn of corruptValues) {
      const piece = createPiece("straight-full", { turn } as Partial<Piece>);
      expect(piece.turn).toBe(0);
    }
    for (const flag of [Number.NaN, "true", null, 1] as unknown as boolean[]) {
      for (const key of ["flip", "reverse", "autoTurn"] as const) {
        const piece = createPiece("straight-full", { [key]: flag } as Partial<Piece>);
        expect(piece[key]).toBe(false);
      }
    }
    const template = { turn: 15, flip: true, reverse: true, autoTurn: true } as Partial<Piece>;
    expect(createPiece("straight-full", template)).toMatchObject(template);
  });

  it("generates pieces with a valid defId when the template defId is corrupt", () => {
    const corruptDefIds = [null, undefined, 123, {}, []] as unknown as string[];
    for (const defId of corruptDefIds) {
      const piece = createPiece("straight-full", { defId } as Partial<Piece>);
      expect(typeof piece.defId).toBe("string");
      expect(piece.defId.length).toBeGreaterThan(0);
      expect(trackSchema.safeParse({ ...createTrack(), pieces: [piece] }).success).toBe(true);
    }

    const explicit = createPiece("straight-full", { defId: "corner-90" } as Partial<Piece>);
    expect(explicit.defId).toBe("corner-90");
  });

  it("creates pieces with a finite free pose when the template pose is corrupt", () => {
    const missingPoses = [
      Number.NaN,
      Number.POSITIVE_INFINITY,
      42,
      "free",
    ] as unknown as Array<Piece["free"]>;
    for (const free of missingPoses) {
      const piece = createPiece("straight-full", { free } as Partial<Piece>);
      expect(trackSchema.safeParse({ ...createTrack(), pieces: [piece] }).success).toBe(true);
      expect(piece.free).toBeUndefined();
    }

    const corruptPoses: Array<{ input: unknown; expected: { x: number; y: number; heading: number } }> = [
      { input: { x: Number.NaN, y: 0, heading: 0 }, expected: { x: 0, y: 0, heading: 0 } },
      { input: { x: 0, y: Number.POSITIVE_INFINITY, heading: 0 }, expected: { x: 0, y: 0, heading: 0 } },
      { input: { x: 0, y: 0, heading: Number.NEGATIVE_INFINITY }, expected: { x: 0, y: 0, heading: 0 } },
      { input: { x: 10, y: 20 }, expected: { x: 10, y: 20, heading: 0 } },
    ];
    for (const { input, expected } of corruptPoses) {
      const piece = createPiece("straight-full", { free: input } as Partial<Piece>);
      expect(trackSchema.safeParse({ ...createTrack(), pieces: [piece] }).success).toBe(true);
      expect(piece.free).toEqual(expected);
    }

    const explicit = createPiece("straight-full", { free: { x: 10, y: 20, heading: 45 } });
    expect(explicit.free).toEqual({ x: 10, y: 20, heading: 45 });
  });
});
