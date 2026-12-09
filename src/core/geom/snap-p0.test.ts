import { describe, expect, it } from "vitest";
import { createTrack, createPiece } from "../model/factory";
import { buildLayout } from "./layout";
import { snapFreePose } from "./snap";

const track = (...pieces: Parameters<typeof createPiece>[]) =>
  ({ ...createTrack(), pieces: pieces.map(([id, partial]) => createPiece(id, partial)) });

describe("P0 吸附不分头尾", () => {
  // 起点：entry (0,0) heading 0，exit (60,0) heading 0
  const layout = buildLayout(track(["start"]));

  it("头头相对：被拖模块入口倒转 180° 靠近起点入口，能吸附并对齐朝向", () => {
    const result = snapFreePose(layout, {
      index: 1,
      turn: 0,
      // entry 在起点 entry 附近，heading 180（倒转，与起点 entry 面对面）
      entry: { x: 3, y: 1, heading: 180, z: 0, roll: 0 },
      exit: { x: -117, y: 1, heading: 180, z: 0, roll: 0 },
    });
    expect(result.target).toBeDefined();
    expect(result.target).toMatchObject({ end: "entry", otherEnd: "entry", index: 0 });
    // 对齐到与起点 entry 相反的朝向 180，位置吸附到 (0,0)
    expect(result.pose.x).toBeCloseTo(0, 3);
    expect(result.pose.y).toBeCloseTo(0, 3);
    expect(result.pose.heading).toBeCloseTo(180, 3);
  });

  it("尾尾相对：被拖模块出口倒转 180° 靠近起点出口，能吸附", () => {
    const result = snapFreePose(layout, {
      index: 1,
      turn: 0,
      entry: { x: 177, y: -1, heading: 180, z: 0, roll: 0 },
      exit: { x: 57, y: -1, heading: 180, z: 0, roll: 0 },
    });
    expect(result.target).toMatchObject({ end: "exit", otherEnd: "exit", index: 0 });
    // 出口吸附到起点出口 (60,0)，入口退到 (180,0)
    expect(result.target!.point.x).toBeCloseTo(60, 3);
    expect(result.target!.point.y).toBeCloseTo(0, 3);
    expect(result.pose.heading).toBeCloseTo(180, 3);
  });

  it("两端同时落在吸附范围内时，返回两个 target 供同时高亮", () => {
    // 构造一个长度恰好等于起点长度、且两端都落在起点两端附近的模块
    // 起点 entry(0,0)/exit(60,0)。让被拖 entry 靠 (60,0)、exit 靠 (0,0)（倒转，尾头+头尾双向）
    const result = snapFreePose(layout, {
      index: 1,
      turn: 0,
      entry: { x: 61, y: 1, heading: 180, z: 0, roll: 0 },
      exit: { x: 1, y: -1, heading: 180, z: 0, roll: 0 },
    });
    expect(result.targets.length).toBeGreaterThanOrEqual(2);
  });
});

describe("P0 吸附端到端：吸附后确实接上", () => {
  const mkTrack = (pose: { x: number; y: number; heading: number }) => ({
    ...createTrack(),
    pieces: [createPiece("start"), createPiece("straight-full", { free: pose })],
  });

  it("头头相对吸附后，两模块入口位置重合、朝向相反", () => {
    const layout = buildLayout(mkTrack({ x: 0, y: 0, heading: 0 }));
    const result = snapFreePose(layout, {
      index: 1,
      turn: 0,
      entry: { x: 3, y: 2, heading: 178, z: 0, roll: 0 },
      exit: { x: -117, y: 2, heading: 178, z: 0, roll: 0 },
    });
    const after = buildLayout(mkTrack(result.pose));
    // 起点入口与第二段入口应重合（头头相接），朝向相差 180°
    expect(after.pieces[1]!.entry.x).toBeCloseTo(after.pieces[0]!.entry.x, 3);
    expect(after.pieces[1]!.entry.y).toBeCloseTo(after.pieces[0]!.entry.y, 3);
    // 朝向相差应恰好 180°（头头相对）
    const rawDiff = Math.abs(after.pieces[1]!.entry.heading - after.pieces[0]!.entry.heading) % 360;
    expect(Math.abs(rawDiff - 180)).toBeLessThan(0.01);
  });
});

describe("连接提示范围", () => {
  const hintLayout = buildLayout(track(["start"]));

  it("超出吸附范围但在提示范围内时，返回 hint 而非 target", () => {
    // 起点 entry (0,0)。让被拖模块入口距 (0,0) 约 12cm（>6cm 吸附、<18cm 提示），朝向相反可头头相接
    const result = snapFreePose(hintLayout, {
      index: 1,
      turn: 0,
      entry: { x: 12, y: 0, heading: 180, z: 0, roll: 0 },
      exit: { x: -108, y: 0, heading: 180, z: 0, roll: 0 },
    });
    expect(result.targets).toHaveLength(0);
    expect(result.hints.length).toBeGreaterThan(0);
    expect(result.hints.every((h) => !h.active)).toBe(true);
  });

  it("在吸附范围内时 target.active 为 true", () => {
    const result = snapFreePose(hintLayout, {
      index: 1,
      turn: 0,
      entry: { x: 3, y: 0, heading: 180, z: 0, roll: 0 },
      exit: { x: -117, y: 0, heading: 180, z: 0, roll: 0 },
    });
    expect(result.targets.length).toBeGreaterThan(0);
    expect(result.targets.every((t) => t.active)).toBe(true);
  });
});
