import { describe, expect, it } from "vitest";
import { snapFreePose, SNAP_DISTANCE } from "./snap";
import { buildLayout } from "./layout";
import { createPiece, createTrack } from "../model/factory";
import type { SnapInput } from "./snap";

const SNAP_INPUT: SnapInput = {
  index: 0,
  turn: 0,
  entry: { x: 0, y: 0, heading: 0, z: 0, roll: 0 },
  exit: { x: 10, y: 0, heading: 0, z: 0, roll: 0 },
};

function trackWithBadPort() {
  const track = {
    ...createTrack({ startDefId: "start" }),
    pieces: [createPiece("start"), createPiece("straight-full", { uid: "bad", free: { x: 0, y: 0, heading: 0 } })],
  };
  const layout = buildLayout(track);
  layout.pieces[1]!.entry.x = Number.NaN;
  layout.pieces[1]!.exit.x = Number.POSITIVE_INFINITY;
  return layout;
}

describe("S1262 吸附跳过损坏缓存端口", () => {
  it("非有限端口坐标不中断吸附也不产生吸附目标", () => {
    const layout = trackWithBadPort();
    expect(() => snapFreePose(layout, SNAP_INPUT)).not.toThrow();
    const result = snapFreePose(layout, SNAP_INPUT);
    expect(result.targets).toEqual([]);
    for (const target of result.hints) {
      expect(Number.isFinite(target.point.x)).toBe(true);
      expect(Number.isFinite(target.point.y)).toBe(true);
    }
  });

  it("正常端口仍可吸附", () => {
    const track = {
      ...createTrack({ startDefId: "start" }),
      pieces: [createPiece("start"), createPiece("straight-full", { uid: "target", free: { x: 20, y: 0, heading: 0 } })],
    };
    const layout = buildLayout(track);
    const nearStart = layout.pieces[1]!.entry;
    const input: SnapInput = {
      ...SNAP_INPUT,
      index: 99,
      entry: { x: nearStart.x, y: nearStart.y, heading: nearStart.heading, z: 0, roll: 0 },
      exit: { x: nearStart.x + 10, y: nearStart.y, heading: nearStart.heading, z: 0, roll: 0 },
    };
    const result = snapFreePose(layout, input);
    expect(result.targets.length).toBeGreaterThan(0);
    for (const target of result.targets) expect(Number.isFinite(target.point.x)).toBe(true);
    expect(SNAP_DISTANCE).toBeGreaterThan(0);
  });
});
