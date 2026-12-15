import { describe, expect, it } from "vitest";
import { getPieceDef } from "./catalog";
import { buildPiecePreviewLayout } from "./piece-preview";
import type { PieceDef } from "./model/types";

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

  it("把负高度预览的车道表面一同抬升到地面以上", () => {
    const base = getPieceDef("rainbow-changer")!;
    const def: PieceDef = {
      ...base,
      id: "custom-rainbow",
      height: { kind: "profile", samples: [0, -200, 0] },
    };
    const layout = buildPiecePreviewLayout(def);
    const piece = layout.pieces[0]!;
    const surfaces = piece.samples.surfaces;

    expect(surfaces).toHaveLength(5);
    const liftedZ = piece.samples.centerline[0]!.z;
    expect(liftedZ).toBeCloseTo(200, 6);
    for (const surface of surfaces!) {
      for (const samples of [surface.centerline, surface.left, surface.right]) {
        expect(Math.min(...samples.map((sample) => sample.z))).toBeGreaterThanOrEqual(0);
        expect(samples[0]!.z).toBeCloseTo(liftedZ, 6);
      }
      for (const point of surface.outline as unknown as Array<{ z: number }>) {
        expect(point.z).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it("抬升后样本自带出入口高度与模块出入口一致", () => {
    const base = getPieceDef("bank-30")!;
    const def: PieceDef = {
      ...base,
      id: "custom-negative-bank",
      height: { kind: "profile", samples: [0, -200, 0] },
    };
    const piece = buildPiecePreviewLayout(def).pieces[0]!;
    expect(piece.samples.entry.z).toBe(piece.entry.z);
    expect(piece.samples.exit.z).toBe(piece.exit.z);
    expect(piece.samples.entry.z).toBeGreaterThan(0);
    expect(piece.samples.centerline[0]!.z).toBeCloseTo(piece.samples.entry.z, 6);
  });
});
