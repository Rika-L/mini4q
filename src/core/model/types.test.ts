import { describe, expect, it } from "vitest";
import { buildLayout } from "../geom/layout";
import { createPiece, createTrack } from "./factory";
import { isTurningPath, type PieceDef, type Track } from "./types";

describe("isTurningPath 容忍损坏的路径容器", () => {
  it("非对象路径返回 false 且不抛异常", () => {
    for (const bad of [null, undefined, 42, "arc", {}]) {
      expect(() => isTurningPath(bad as never)).not.toThrow();
      expect(isTurningPath(bad as never)).toBe(false);
    }
    expect(isTurningPath({ kind: "arc", radius: 10, angle: 90 })).toBe(true);
    expect(isTurningPath({ kind: "bezier", out: { x: 10, y: 0 }, turn: 45 })).toBe(true);
    expect(isTurningPath({ kind: "line", length: 10 })).toBe(false);
  });

  it("自动转向模块的定义路径损坏时布局不抛异常", () => {
    const track: Track = {
      ...createTrack(),
      pieces: [createPiece("broken-corner", { autoTurn: true })],
    };
    const brokenDef = {
      id: "broken-corner",
      name: "损坏弯道",
      category: "corner",
      size: { w: 10, h: 10 },
      length: 10,
      lapLength: 0.01,
      source: "spec",
      path: null,
      height: { kind: "flat" },
      tone: "base",
    } as unknown as PieceDef;
    const lookup = (id: string) => (id === "broken-corner" ? brokenDef : undefined);
    expect(() => buildLayout(track, lookup)).not.toThrow();
    expect(buildLayout(track, lookup).pieces).toHaveLength(1);
  });
});
