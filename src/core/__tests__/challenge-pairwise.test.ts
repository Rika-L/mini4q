import { describe, expect, it } from "vitest";
import { getCatalog } from "../catalog";
import { analyzeTrack, buildLayout, isPortConnected, PORT_JOIN_DISTANCE } from "../geom";
import { createPiece, createTrack } from "../model/factory";

/**
 * 难点零件两两相接的全量回归：38 × 38 种前后组合。
 *
 * 顺序拼接是最常用的搭建方式，任何两个难点前后相接都必须：
 * 1. 端口位置重合（接缝 ≤ 容差）；
 * 2. `isPortConnected` 如实报告两端已连接；
 * 3. 校验器不误报 `joint-gap`。
 *
 * 单个零件的吸附回归见 `challenge-connections.test.ts`；这里只覆盖「零件对」。
 */
describe("难点零件两两拼接", () => {
  const defs = getCatalog(5).filter((piece) => piece.challenge);

  it.each(defs.flatMap((first) => defs.map((second) => ({ first, second }))))(
    "$first.id -> $second.id",
    ({ first, second }) => {
      const track = {
        ...createTrack(),
        pieces: [createPiece("start"), createPiece(first.id), createPiece(second.id)],
      };
      const { layout, issues } = analyzeTrack(track);
      const before = layout.pieces[1]!;
      const after = layout.pieces[2]!;
      const label = `${first.id} -> ${second.id}`;

      const gap = Math.hypot(after.entry.x - before.exit.x, after.entry.y - before.exit.y);
      expect(gap, label).toBeLessThanOrEqual(PORT_JOIN_DISTANCE);
      expect(gap, label).toBeLessThan(1e-6);
      expect(isPortConnected(layout.pieces, 1, "exit"), label).toBe(true);
      expect(isPortConnected(layout.pieces, 2, "entry"), label).toBe(true);
      expect(issues.some((issue) => issue.code === "joint-gap" && issue.pieceIndex === 2), label).toBe(false);
    },
  );

  it("覆盖全部难点零件", () => {
    expect(defs).toHaveLength(38);
  });
});
