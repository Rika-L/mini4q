import { describe, expect, it } from "vitest";
import { findMisalignments, usablePieceLayout } from "./auto-align";
import { buildLayout } from "./layout";
import { createPiece, createTrack } from "../model/factory";
import type { TrackLayout } from "./layout";

describe("S1259 自动对齐容忍损坏布局与端口", () => {
  it("模块列表容器损坏时返回空对齐列表而不抛 TypeError", () => {
    for (const pieces of [null, undefined, 42, "bad"] as never[]) {
      const damaged = { pieces } as unknown as TrackLayout;
      expect(() => findMisalignments(damaged)).not.toThrow();
      expect(findMisalignments(damaged)).toEqual([]);
    }
  });

  it("端口坐标或朝向非有限的模块按不可用处理", () => {
    const valid = {
      def: { id: "straight-full" },
      samples: { outline: [{ x: 0, y: 0 }, { x: 1, y: 0 }] },
      entry: { x: 0, y: 0, heading: 0 },
      exit: { x: 10, y: 0, heading: 0 },
    };
    expect(usablePieceLayout(valid as never)).toBe(true);
    for (const bad of [Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(usablePieceLayout({ ...valid, entry: { ...valid.entry, x: bad } } as never)).toBe(false);
      expect(usablePieceLayout({ ...valid, exit: { ...valid.exit, heading: bad } } as never)).toBe(false);
    }
  });

  it("损坏端口的模块不会产出伪对齐候选", () => {
    const track = {
      ...createTrack({ startDefId: "start" }),
      pieces: [createPiece("start"), createPiece("straight-full")],
    };
    const layout = buildLayout(track);
    layout.pieces[1]!.entry.x = Number.NaN;
    expect(() => findMisalignments(layout)).not.toThrow();
    expect(findMisalignments(layout)).toEqual([]);
  });
});
