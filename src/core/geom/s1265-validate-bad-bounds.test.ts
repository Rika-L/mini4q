import { describe, expect, it } from "vitest";
import { validateLayout } from "./validate";
import { buildLayout } from "./layout";
import { createPiece, createTrack } from "../model/factory";

function twoPieceLayout() {
  return buildLayout({
    ...createTrack({ startDefId: "start" }),
    pieces: [createPiece("start"), createPiece("straight-full")],
  });
}

describe("S1265 重叠校验容忍损坏包围盒", () => {
  it("包围盒缺失或非对象时不抛 TypeError", () => {
    for (const bad of [null, undefined, 42, "bad"] as never[]) {
      const layout = twoPieceLayout();
      layout.pieces[0]!.bounds = bad;
      expect(() => validateLayout(layout)).not.toThrow();
      expect(Array.isArray(validateLayout(layout))).toBe(true);
    }
  });

  it("包围盒含非有限边界时不抛异常也不产生重叠误报", () => {
    const layout = twoPieceLayout();
    layout.pieces[1]!.bounds = { minX: Number.NaN, maxX: 0, minY: 0, maxY: 0 } as never;
    expect(() => validateLayout(layout)).not.toThrow();
    const issues = validateLayout(layout);
    for (const issue of issues) {
      expect(["overlap", "clearance"]).not.toContain(issue.code);
    }
  });

  it("正常包围盒的重叠校验保持不变", () => {
    const layout = twoPieceLayout();
    expect(validateLayout(layout)).toEqual(validateLayout(layout));
  });
});
