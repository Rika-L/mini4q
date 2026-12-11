import { describe, expect, it } from "vitest";
import { getCatalog } from "@/core/catalog";
import { buildLayout } from "@/core/geom";
import { createPiece, createTrack } from "@/core/model/factory";
import { buildTrackLayout } from "./adapter";
import { PLAN_CATALOG } from "./plan-footprint";

/**
 * 难点零件两两相接时，2D 平面足迹的求解端口必须重合。
 *
 * 内核（core/geom）的连接已在 challenge-pairwise.test.ts 覆盖；这里验证
 * 江门 2D 渲染用的足迹目录在同样的赛道上不会算出断口，避免「数据连上、
 * 画面断开」的错觉。注意 PLAN_CATALOG 只替换横坡件的车道形状，端口仍用
 * 端口来自真实轨道几何，求解端口必须与内核一致。
 */
describe("难点零件 2D 足迹两两拼接", () => {
  const defs = getCatalog(5).filter((piece) => piece.challenge);

  it.each(defs.flatMap((first) => defs.map((second) => ({ first, second }))))(
    "$first.id -> $second.id",
    ({ first, second }) => {
      const track = {
        ...createTrack(),
        pieces: [createPiece("start"), createPiece(first.id), createPiece(second.id)],
      };
      const solved = buildTrackLayout(buildLayout(track), PLAN_CATALOG);
      const before = solved.modules[1]!;
      const after = solved.modules[2]!;
      const label = `${first.id} -> ${second.id}`;
      const gap = Math.hypot(before.outlet.x - after.inlet.x, before.outlet.y - after.inlet.y);
      // 江门内部单位 1cm = 1.2
      expect(gap / 1.2, label).toBeLessThan(0.05);
    },
  );

  it("覆盖全部难点零件", () => {
    expect(defs).toHaveLength(38);
  });
});
