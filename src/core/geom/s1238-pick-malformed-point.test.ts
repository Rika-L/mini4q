import { describe, expect, it } from "vitest";
import { pickPiece } from "./pick";
import { buildLayout } from "./layout";
import { createPiece, createTrack } from "../model/factory";

const layout = buildLayout({
  ...createTrack({ startDefId: "start" }),
  pieces: [createPiece("start"), createPiece("straight-full")],
});

describe("S1238 拾取容忍损坏坐标容器", () => {
  it("缺失或非对象坐标按未命中处理而不抛 TypeError", () => {
    for (const point of [null, undefined, 42, "bad", [], true] as never[]) {
      expect(() => pickPiece(layout, point)).not.toThrow();
      expect(pickPiece(layout, point)).toBeNull();
    }
  });

  it("普通坐标仍按原逻辑命中起点", () => {
    const start = layout.pieces[0]!;
    expect(pickPiece(layout, { x: start.entry.x, y: start.entry.y })).toBe(start);
  });
});
