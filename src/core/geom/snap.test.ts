import { describe, expect, it } from "vitest";
import { createPiece, createTrack } from "../model/factory";
import type { Piece, Track } from "../model/types";
import { buildLayout, CLOSE_TOLERANCE } from "./layout";
import { snapFreePose, SNAP_DISTANCE } from "./snap";
import { analyzeTrack } from "./validate";

const near = (a: number, b: number, eps = 1e-6) => expect(Math.abs(a - b)).toBeLessThanOrEqual(eps);

type Spec = { id: string } & Partial<Omit<Piece, "uid" | "defId">>;

function track(...specs: Spec[]): Track {
  const base = createTrack();
  return { ...base, pieces: specs.map(({ id, ...rest }) => createPiece(id, rest)) };
}

describe("自由摆放", () => {
  it("默认模块接在前一个模块的出口上，接缝偏差为 0", () => {
    const layout = buildLayout(track({ id: "start" }, { id: "straight-full" }));
    expect(layout.pieces[1].joint.gap).toBe(0);
    expect(layout.pieces[1].entry).toMatchObject({ x: 120, y: 0, heading: 0 });
  });

  it("设置了位置后模块放在该位置，后续模块从它的出口继续", () => {
    const layout = buildLayout(track({ id: "start" }, { id: "straight-full", free: { x: 200, y: 100, heading: 90 } }));
    expect(layout.pieces[1].entry).toMatchObject({ x: 200, y: 100, heading: 90 });
    expect(layout.pieces[1].joint.gap).toBeCloseTo(128, 0);
    const next = buildLayout(
      track({ id: "start" }, { id: "straight-full", free: { x: 200, y: 100, heading: 90 } }, { id: "straight-full" }),
    );
    expect(next.pieces[2].entry).toMatchObject({ x: 200, y: 220, heading: 90 });
    expect(next.pieces[2].joint.gap).toBe(0);
  });

  it("高度与横坡仍按顺序继承，与摆放位置无关", () => {
    const layout = buildLayout(
      track({ id: "start" }, { id: "slope-full-up" }, { id: "straight-full", free: { x: 0, y: 300, heading: 0 } }),
    );
    expect(layout.pieces[2].entry.z).toBe(75);
  });

  it("转角叠加在自由摆放的朝向上", () => {
    const layout = buildLayout(track({ id: "start" }, { id: "straight-full", free: { x: 0, y: 0, heading: 10 }, turn: 15 }));
    expect(layout.pieces[1].entry.heading).toBe(25);
  });

  it("模块没有接到前一个模块上时给出警告", () => {
    const issues = analyzeTrack(track({ id: "start" }, { id: "straight-full", free: { x: 0, y: 300, heading: 0 } })).issues;
    const issue = issues.find((i) => i.code === "joint-gap");
    expect(issue?.level).toBe("warning");
    expect(issue?.message).toContain("没有接到前一个模块上");
  });

  it("接上的模块不会产生接缝警告", () => {
    const issues = analyzeTrack(track({ id: "start" }, { id: "straight-full", free: { x: 120, y: 0, heading: 0 } })).issues;
    expect(issues.map((i) => i.code)).not.toContain("joint-gap");
  });
});

describe("吸附", () => {
  const layout = buildLayout(track({ id: "start" }, { id: "straight-full" }));

  it("入口靠近另一个模块的出口时吸到端口上并对齐朝向", () => {
    // 把第 2 个直道拖到起点出口（120, 0）附近，朝向偏 10°
    const result = snapFreePose(layout, {
      index: 1,
      turn: 0,
      entry: { x: 126, y: 4, heading: 10, z: 0, roll: 0 },
      exit: { x: 246, y: 4, heading: 10, z: 0, roll: 0 },
    });
    expect(result.target).toMatchObject({ end: "entry", index: 0 });
    expect(result.pose).toMatchObject({ x: 120, y: 0, heading: 0 });
  });

  it("朝向相差超过一个步长时不吸附到端口，改为吸到网格", () => {
    const result = snapFreePose(layout, {
      index: 1,
      turn: 0,
      entry: { x: 124, y: 2, heading: 40, z: 0, roll: 0 },
      exit: { x: 244, y: 2, heading: 40, z: 0, roll: 0 },
    });
    expect(result.target).toBeUndefined();
    expect(result.pose).toMatchObject({ x: 125, y: 0, heading: 40 });
  });

  it("出口靠近另一个模块的入口时，按出口对齐并整体平移", () => {
    // 被拖动模块的出口在起点入口（0, 0）附近
    const result = snapFreePose(layout, {
      index: 1,
      turn: 0,
      entry: { x: -116, y: 3, heading: -5, z: 0, roll: 0 },
      exit: { x: 4, y: 3, heading: -5, z: 0, roll: 0 },
    });
    expect(result.target).toMatchObject({ end: "exit", index: 0 });
    expect(result.pose.x).toBeCloseTo(-120, 6);
    expect(result.pose.y).toBeCloseTo(0, 6);
    expect(result.pose.heading).toBeCloseTo(0, 6);
  });

  it("超出吸附范围时只吸到网格", () => {
    const result = snapFreePose(layout, {
      index: 1,
      turn: 15,
      entry: { x: 120 + SNAP_DISTANCE + 1, y: 7.3, heading: 0, z: 0, roll: 0 },
      exit: { x: 300, y: 7.3, heading: 0, z: 0, roll: 0 },
    });
    expect(result.target).toBeUndefined();
    expect(result.pose).toEqual({ x: 130, y: 5, heading: -15 });
  });

  it("吸到端口后摆放结果与端口完全接上", () => {
    const snapped = snapFreePose(layout, {
      index: 1,
      turn: 0,
      entry: { x: 123, y: -2, heading: -8, z: 0, roll: 0 },
      exit: { x: 243, y: -2, heading: -8, z: 0, roll: 0 },
    }).pose;
    const after = buildLayout(track({ id: "start" }, { id: "straight-full", free: snapped }));
    expect(after.pieces[1].joint.gap).toBeLessThanOrEqual(CLOSE_TOLERANCE.position);
    near(after.pieces[1].joint.headingDiff, 0);
  });
});
