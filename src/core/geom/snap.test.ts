import { describe, expect, it } from "vitest";
import { createPiece, createTrack } from "../model/factory";
import type { Piece, Track } from "../model/types";
import { buildLayout, CLOSE_TOLERANCE, TRACK_WIDTH } from "./layout";
import { samplePiece } from "./sample";
import { snapFreePose, SNAP_DISTANCE, SNAP_HINT_DISTANCE } from "./snap";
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
    expect(layout.pieces[1].entry).toMatchObject({ x: 60, y: 0, heading: 0 });
  });

  it("设置了位置后模块放在该位置，后续模块从它的出口继续", () => {
    const layout = buildLayout(track({ id: "start" }, { id: "straight-full", free: { x: 200, y: 100, heading: 90 } }));
    expect(layout.pieces[1].entry).toMatchObject({ x: 200, y: 100, heading: 90 });
    expect(layout.pieces[1].joint.gap).toBeCloseTo(172, 0);
    const next = buildLayout(
      track({ id: "start" }, { id: "straight-full", free: { x: 200, y: 100, heading: 90 } }, { id: "straight-full" }),
    );
    expect(next.pieces[2].entry).toMatchObject({ x: 200, y: 220, heading: 90 });
    expect(next.pieces[2].joint.gap).toBe(0);
  });

  it("高度按端口连接传播，拆开后孤立的模块回到地面", () => {
    const layout = buildLayout(
      track({ id: "start" }, { id: "bank-30" }, { id: "straight-full", free: { x: 0, y: 300, heading: 0 } }),
    );
    expect(layout.pieces[1].exit.z).toBe(160.77);
    expect(layout.pieces[2].entry.z).toBe(0);
  });

  it("数组顺序与连接顺序不一致时，高度按实际连接走", () => {
    // 直道排在坡道后面，但被摆到坡道入口处接上：它应该仍是地面高度
    const layout = buildLayout(
      track(
        { id: "start" },
        { id: "bank-30", free: { x: 60, y: 0, heading: 0 } },
        { id: "straight-full", free: { x: 0, y: 0, heading: 0 } },
      ),
    );
    expect(layout.pieces[1].entry.z).toBe(0);
    expect(layout.pieces[1].exit.z).toBe(160.77);
  });

  it("转角叠加在自由摆放的朝向上", () => {
    const layout = buildLayout(track({ id: "start" }, { id: "straight-full", free: { x: 0, y: 0, heading: 10 }, turn: 15 }));
    expect(layout.pieces[1].entry.heading).toBe(25);
  });

  it("模块入口悬空时给出警告", () => {
    const issues = analyzeTrack(track({ id: "start" }, { id: "straight-full", free: { x: 0, y: 300, heading: 0 } })).issues;
    const issue = issues.find((i) => i.code === "joint-gap");
    expect(issue?.level).toBe("warning");
    expect(issue?.message).toContain("入口没有接到其他模块上");
  });

  it("接上的模块不会产生接缝警告", () => {
    const issues = analyzeTrack(track({ id: "start" }, { id: "straight-full", free: { x: 60, y: 0, heading: 0 } })).issues;
    expect(issues.map((i) => i.code)).not.toContain("joint-gap");
  });

  it("数组顺序不相邻但端口接上时，不误报接缝警告", () => {
    // 第 3 个模块在数组里跟着远处的第 2 个模块，但入口实际接在起点出口上
    const issues = analyzeTrack(
      track(
        { id: "start" },
        { id: "straight-full", free: { x: 1000, y: 0, heading: 0 } },
        { id: "straight-full", free: { x: 60, y: 0, heading: 0 } },
      ),
    ).issues;
    expect(issues.filter((i) => i.code === "joint-gap").map((i) => i.pieceIndex)).not.toContain(2);
  });
});

describe("吸附", () => {
  const layout = buildLayout(track({ id: "start" }, { id: "straight-full" }));

  it("非有限网格间距退化为不吸附网格，不产生 NaN 位姿", () => {
    const input = { index: 1, turn: 0, entry: { x: 237, y: 113, heading: 0, z: 0, roll: 0 }, exit: { x: 357, y: 113, heading: 0, z: 0, roll: 0 } };
    for (const grid of [Number.NaN, Number.POSITIVE_INFINITY, 0, -5]) {
      const pose = snapFreePose(layout, input, grid).pose;
      expect(Number.isFinite(pose.x)).toBe(true);
      expect(Number.isFinite(pose.y)).toBe(true);
      expect(pose.x).toBe(237);
      expect(pose.y).toBe(113);
    }
  });

  it("非有限拖动坐标不产生吸附目标或 NaN 位姿", () => {
    const invalid = [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY];
    for (const bad of invalid) {
      for (const input of [
        { index: 1, turn: 0, entry: { x: bad, y: 113, heading: 0, z: 0, roll: 0 }, exit: { x: 357, y: 113, heading: 0, z: 0, roll: 0 } },
        { index: 1, turn: 0, entry: { x: 237, y: bad, heading: 0, z: 0, roll: 0 }, exit: { x: 357, y: 113, heading: 0, z: 0, roll: 0 } },
        { index: 1, turn: 0, entry: { x: 237, y: 113, heading: 0, z: 0, roll: 0 }, exit: { x: bad, y: 113, heading: 0, z: 0, roll: 0 } },
        { index: 1, turn: 0, entry: { x: 237, y: 113, heading: 0, z: 0, roll: 0 }, exit: { x: 357, y: bad, heading: 0, z: 0, roll: 0 } },
      ]) {
        const result = snapFreePose(layout, input);
        expect(Number.isFinite(result.pose.x)).toBe(true);
        expect(Number.isFinite(result.pose.y)).toBe(true);
        expect(result.targets).toEqual([]);
        expect(result.hints).toEqual([]);
      }
    }
  });

  it("拖动端口对象缺失时回退到原点姿态，不抛异常", () => {
    const valid = { x: 357, y: 113, heading: 0, z: 0, roll: 0 };
    for (const bad of [null, undefined, 42, "entry"]) {
      for (const input of [
        { index: 1, turn: 0, entry: bad, exit: valid },
        { index: 1, turn: 0, entry: valid, exit: bad },
      ]) {
        expect(() => snapFreePose(layout, input as never)).not.toThrow();
        const pose = snapFreePose(layout, input as never).pose;
        expect(Number.isFinite(pose.x)).toBe(true);
        expect(Number.isFinite(pose.y)).toBe(true);
        expect(Number.isFinite(pose.heading)).toBe(true);
      }
    }
  });

  it("非预设网格间距回退到默认预设步长，与全局口径一致", () => {
    const input = { index: 1, turn: 0, entry: { x: 237, y: 113, heading: 0, z: 0, roll: 0 }, exit: { x: 357, y: 113, heading: 0, z: 0, roll: 0 } };
    // normalizeGridStep 只认预设步长，非预设值（7/12）与显式传入默认值一致：10cm
    expect(snapFreePose(layout, input, 7).pose).toEqual(snapFreePose(layout, input, 10).pose);
    expect(snapFreePose(layout, input, 12).pose).toEqual(snapFreePose(layout, input, 10).pose);
  });

  it("跨网格边界的近邻端口仍然给出吸附提示", () => {
    // 起点出口在 (60, 0)，把入口放在 x=60+17.5：落在另一个网格桶，
    // 但仍在 18cm 提示范围内，空间哈希必须检查相邻桶才不会漏掉提示。
    const result = snapFreePose(layout, {
      index: 1,
      turn: 0,
      entry: { x: 60 + SNAP_HINT_DISTANCE - 0.5, y: 0, heading: 0, z: 0, roll: 0 },
      exit: { x: 180 + SNAP_HINT_DISTANCE - 0.5, y: 0, heading: 0, z: 0, roll: 0 },
    });
    expect(result.hints.some((hint) => hint.index === 0 && hint.end === "entry")).toBe(true);
  });

  it("入口靠近另一个模块的出口时吸到端口上并对齐朝向", () => {
    // 把第 2 个直道拖到起点出口（60, 0）附近，朝向偏 10°
    const result = snapFreePose(layout, {
      index: 1,
      turn: 0,
      entry: { x: 64, y: 2, heading: 10, z: 0, roll: 0 },
      exit: { x: 184, y: 2, heading: 10, z: 0, roll: 0 },
    });
    expect(result.target).toMatchObject({ end: "entry", index: 0 });
    expect(result.pose).toMatchObject({ x: 60, y: 0, heading: 0 });
  });

  it("朝向相差超过一个步长时不吸附到端口，改为吸到网格", () => {
    const result = snapFreePose(layout, {
      index: 1,
      turn: 0,
      entry: { x: 64, y: 2, heading: 40, z: 0, roll: 0 },
      exit: { x: 184, y: 2, heading: 40, z: 0, roll: 0 },
    });
    expect(result.target).toBeUndefined();
    expect(result.pose).toMatchObject({ x: 65, y: 0, heading: 40 });
  });

  it("出口吸附时先按朝向旋转再平移，出口落在目标端口", () => {
    // 被拖动模块的出口在起点入口（0, 0）附近，朝向偏 -5°
    const result = snapFreePose(layout, {
      index: 1,
      turn: 0,
      entry: { x: -116, y: 3, heading: -5, z: 0, roll: 0 },
      exit: { x: 4, y: 3, heading: -5, z: 0, roll: 0 },
    });
    expect(result.target).toMatchObject({ end: "exit", index: 0 });
    // 旋转 5° 后 entry→exit 向量也跟着转，入口要退到 (-119.54, -10.46)
    expect(result.pose.x).toBeCloseTo(-119.543, 3);
    expect(result.pose.y).toBeCloseTo(-10.459, 3);
    expect(result.pose.heading).toBeCloseTo(0, 6);
  });

  it("超出吸附范围时只吸到网格", () => {
    const result = snapFreePose(layout, {
      index: 1,
      turn: 15,
      entry: { x: 60 + SNAP_DISTANCE + 1, y: 7.3, heading: 0, z: 0, roll: 0 },
      exit: { x: 300, y: 7.3, heading: 0, z: 0, roll: 0 },
    });
    expect(result.target).toBeUndefined();
    expect(result.pose).toEqual({ x: 65, y: 5, heading: -15 });
  });

  it("弯道出口吸附时按旋转后的向量摆放，出口仍落在目标端口", () => {
    const targetLayout = buildLayout(
      track(
        { id: "start" },
        { id: "straight-full", free: { x: 0, y: 300, heading: 90 } },
        { id: "corner-90" },
      ),
    );
    // 自由摆放的直道入口是一个朝北（90°）的目标端口
    const target = targetLayout.pieces[1]!.entry;
    const curve = buildLayout(track({ id: "start" }, { id: "corner-90" })).pieces[1]!;
    const heading = curve.entry.heading + 10;
    // 先按新朝向采样，得到旋转后的 entry→exit 向量，再把出口摆到目标端口附近
    const rotated = samplePiece(curve.def!, { ...curve.entry, heading }, curve.flip, TRACK_WIDTH[5]).exit;
    const entry = {
      ...curve.entry,
      x: target.x - (rotated.x - curve.entry.x) + 3,
      y: target.y - (rotated.y - curve.entry.y) + 2,
      heading,
    };
    const exit = samplePiece(curve.def!, entry, curve.flip, TRACK_WIDTH[5]).exit;
    const result = snapFreePose(targetLayout, { index: 2, turn: 0, entry, exit });
    expect(result.target).toMatchObject({ end: "exit", index: 1 });

    const after = buildLayout(
      track(
        { id: "start" },
        { id: "straight-full", free: { x: 0, y: 300, heading: 90 } },
        { id: "corner-90", free: result.pose },
      ),
    );
    near(after.pieces[2]!.exit.x, target.x, 1e-6);
    near(after.pieces[2]!.exit.y, target.y, 1e-6);
    near(after.pieces[2]!.exit.heading, target.heading, 1e-6);
  });

  it("带附加转角时，吸附后入口朝向与端口对齐且 turn 不被重复叠加", () => {
    const layout = buildLayout(track({ id: "start" }, { id: "straight-full", turn: 15, free: { x: 1000, y: 1000, heading: -10 } }));
    const target = layout.pieces[0]!.exit;
    const result = snapFreePose(layout, {
      index: 1,
      turn: 15,
      entry: { x: target.x + 4, y: target.y + 2, heading: 5, z: 0, roll: 0 },
      exit: { x: target.x + 124, y: target.y + 2, heading: 5, z: 0, roll: 0 },
    });
    expect(result.target).toMatchObject({ index: 0, end: "entry" });
    const after = buildLayout(track({ id: "start" }, { id: "straight-full", turn: 15, free: result.pose }));
    near(after.pieces[1]!.entry.x, target.x);
    near(after.pieces[1]!.entry.y, target.y);
    near(after.pieces[1]!.entry.heading, target.heading);
  });

  it("吸到端口后摆放结果与端口完全接上", () => {
    const snapped = snapFreePose(layout, {
      index: 1,
      turn: 0,
      entry: { x: 63, y: -2, heading: -8, z: 0, roll: 0 },
      exit: { x: 183, y: -2, heading: -8, z: 0, roll: 0 },
    }).pose;
    const after = buildLayout(track({ id: "start" }, { id: "straight-full", free: snapped }));
    expect(after.pieces[1].joint.gap).toBeLessThanOrEqual(CLOSE_TOLERANCE.position);
    near(after.pieces[1].joint.headingDiff, 0);
  });
});
