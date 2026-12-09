import { describe, expect, it } from "vitest";
import { getPieceDef } from "./catalog";
import { buildPiecePreviewLayout } from "./piece-preview";

describe("单零件预览布局", () => {
  it("反接坡道抬升到地面以上，不再沉入地台", () => {
    const def = getPieceDef("bank-30")!;
    const layout = buildPiecePreviewLayout(def);
    const p = layout.pieces[0]!;
    const minZ = Math.min(...p.samples.centerline.map((s) => s.z));
    expect(minZ).toBeGreaterThanOrEqual(0);
    // 相对高差保持：入口比出口低一个坡道高度
    expect(p.exit.z - p.entry.z).toBeCloseTo(160.77, 1);
  });

  it("正常坡道预览高度不变", () => {
    const def = getPieceDef("bank-30")!;
    const layout = buildPiecePreviewLayout(def);
    expect(layout.pieces[0]!.entry.z).toBe(0);
  });
});
