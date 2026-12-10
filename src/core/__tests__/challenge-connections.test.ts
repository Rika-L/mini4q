import { describe, expect, it } from "vitest";
import { getCatalog } from "../catalog";
import { buildLayout, PORT_JOIN_DISTANCE } from "../geom";
import { snapFreePose } from "../geom/snap";
import type { Pose } from "../geom/sample";
import { createPiece, createTrack } from "../model/factory";

/**
 * 全部难点零件在「顺序拼接」和「拖拽吸附到任意一端」两种场景下的连接回归。
 *
 * 覆盖每个难点的 flip / reverse 组合：顺序拼接时与后继的接缝必须为 0；
 * 拖拽时入口或出口靠近目标端口且朝向对齐时必须吸附到该端口。
 * 早期只抽样测试普通弯道，横坡与换道类零件的连接从未成体系验证。
 */
describe("难点零件连接", () => {
  const defs = getCatalog(5).filter((piece) => piece.challenge);
  const variants = defs.flatMap((def) =>
    [false, true].flatMap((flip) => [false, true].map((reverse) => ({ def, flip, reverse }))),
  );

  /** 目标：起点 + 一根朝 +y 的直道，出口在 (0,120)、朝向 90° */
  const targetLayout = buildLayout({
    ...createTrack(),
    pieces: [
      createPiece("start"),
      createPiece("straight-full", { free: { x: 0, y: 0, heading: 90 } }),
    ],
  });
  const target = targetLayout.pieces[1]!;

  it("目录中的难点零件数量符合预期", () => {
    expect(defs.length).toBe(38);
    expect(variants).toHaveLength(defs.length * 4);
  });

  it.each(variants)("$def.id flip=$flip reverse=$reverse 顺序拼接无缝", ({ def, flip, reverse }) => {
    const track = {
      ...createTrack(),
      pieces: [
        createPiece("start"),
        createPiece(def.id, { flip, reverse }),
        createPiece("straight-full"),
      ],
    };
    const pieces = buildLayout(track).pieces;
    const piece = pieces[1]!;
    const next = pieces[2]!;
    const gap = Math.hypot(next.entry.x - piece.exit.x, next.entry.y - piece.exit.y);
    expect(gap, `${def.id} flip=${flip} reverse=${reverse}`).toBeLessThanOrEqual(PORT_JOIN_DISTANCE);
    expect(gap, `${def.id} flip=${flip} reverse=${reverse}`).toBeLessThan(1e-6);
  });

  it.each(variants)("$def.id flip=$flip reverse=$reverse 两端均可吸附", ({ def, flip, reverse }) => {
    const track = {
      ...createTrack(),
      pieces: [createPiece("start"), createPiece(def.id, { flip, reverse })],
    };
    const piece = buildLayout(track).pieces[1]!;
    const deltaX = piece.exit.x - piece.entry.x;
    const deltaY = piece.exit.y - piece.entry.y;
    const deltaHeading = piece.exit.heading - piece.entry.heading;
    // 把零件整体转到目标端口朝向，再分别让入口/出口靠近端口
    const angle = ((target.exit.heading - piece.entry.heading) * Math.PI) / 180;
    const rotatedX = deltaX * Math.cos(angle) - deltaY * Math.sin(angle);
    const rotatedY = deltaX * Math.sin(angle) + deltaY * Math.cos(angle);
    const label = `${def.id} flip=${flip} reverse=${reverse}`;

    const entry: Pose = { x: target.exit.x + 1, y: target.exit.y + 1, z: 0, roll: 0, heading: target.exit.heading };
    const exit: Pose = {
      x: entry.x + rotatedX,
      y: entry.y + rotatedY,
      z: 0,
      roll: 0,
      heading: target.exit.heading + deltaHeading,
    };
    const byEntry = snapFreePose(targetLayout, { index: 2, turn: 0, entry, exit });
    expect(byEntry.target, `${label} 入口吸附`).toBeDefined();
    expect(byEntry.target!.point.x, label).toBeCloseTo(target.exit.x, 4);
    expect(byEntry.target!.point.y, label).toBeCloseTo(target.exit.y, 4);

    const atExit: Pose = { x: target.entry.x + 1, y: target.entry.y + 1, z: 0, roll: 0, heading: target.entry.heading - deltaHeading };
    const beforeEntry: Pose = {
      x: atExit.x - rotatedX,
      y: atExit.y - rotatedY,
      z: 0,
      roll: 0,
      heading: target.entry.heading,
    };
    const byExit = snapFreePose(targetLayout, { index: 2, turn: 0, entry: beforeEntry, exit: atExit });
    expect(byExit.target, `${label} 出口吸附`).toBeDefined();
    expect(byExit.target!.point.x, label).toBeCloseTo(target.entry.x, 4);
    expect(byExit.target!.point.y, label).toBeCloseTo(target.entry.y, 4);
  });
});
