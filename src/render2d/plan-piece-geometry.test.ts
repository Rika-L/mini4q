import { describe, expect, it } from "vitest";
import { buildLayout } from "@/core/geom";
import { createPiece, createTrack } from "@/core/model/factory";
import { CM_TO_UNITS } from "@/jiangmen/adapter";
import { getPlanLayout, getPlanPieceGeometry } from "./jiangmen-2d";

describe("plan footprint 几何防御非有限坐标", () => {
  it("损坏的边界容器被忽略，其余有效几何仍能取到有限包围盒", () => {
    const piece = createPiece("rainbow-changer", { uid: "bad-boundary" });
    const layout = buildLayout({ ...createTrack(), pieces: [piece] });
    const module = getPlanLayout(layout).modules[0]!;
    module.boundaries[0] = null as never;

    let entry: ReturnType<ReturnType<typeof getPlanPieceGeometry>["get"]> | undefined;
    expect(() => { entry = getPlanPieceGeometry(layout).get(piece.uid); }).not.toThrow();
    expect(entry).toBeDefined();
    for (const value of [entry!.center.x, entry!.center.y, entry!.bounds.minX, entry!.bounds.minY, entry!.bounds.maxX, entry!.bounds.maxY]) {
      expect(Number.isFinite(value)).toBe(true);
    }
    expect(entry!.bounds.maxX).toBeGreaterThan(entry!.bounds.minX);
  });

  it("单个 NaN 采样点不会污染包围盒，保留其余有限几何", () => {
    const piece = createPiece("rainbow-changer");
    const layout = buildLayout({ ...createTrack(), pieces: [piece] });
    const module = getPlanLayout(layout).modules[0]!;
    expect(module.centerline.length).toBeGreaterThan(2);
    const midpoint = Math.floor(module.centerline.length / 2);
    const finiteMid = module.centerline[midpoint]!;
    module.centerline[midpoint + 1] = { x: Number.NaN, y: Number.NaN };

    const entry = getPlanPieceGeometry(layout).get(piece.uid)!;
    expect(entry).toBeDefined();
    for (const value of [entry.center.x, entry.center.y, entry.bounds.minX, entry.bounds.minY, entry.bounds.maxX, entry.bounds.maxY]) {
      expect(Number.isFinite(value)).toBe(true);
    }
    expect(entry.center.x).toBeCloseTo(finiteMid.x / CM_TO_UNITS, 6);
    expect(entry.center.y).toBeCloseTo(finiteMid.y / CM_TO_UNITS, 6);

    const points = [...module.centerline, ...module.boundaries.flat()].filter(
      (point) => Number.isFinite(point.x) && Number.isFinite(point.y),
    );
    expect(entry.bounds.minX).toBeCloseTo(Math.min(...points.map((point) => point.x / CM_TO_UNITS)), 6);
    expect(entry.bounds.maxX).toBeCloseTo(Math.max(...points.map((point) => point.x / CM_TO_UNITS)), 6);
    expect(entry.bounds.minY).toBeCloseTo(Math.min(...points.map((point) => point.y / CM_TO_UNITS)), 6);
    expect(entry.bounds.maxY).toBeCloseTo(Math.max(...points.map((point) => point.y / CM_TO_UNITS)), 6);
  });

  it("中线中点为非有限坐标时锚点回退到核心布局几何", () => {
    const piece = createPiece("rainbow-changer", { uid: "nan-midpoint" });
    const track = { ...createTrack(), pieces: [piece] };
    const layout = buildLayout(track);
    const module = getPlanLayout(layout).modules.find((candidate) => candidate.id === piece.uid)!;
    expect(module).toBeDefined();
    const midpoint = Math.floor(module.centerline.length / 2);
    module.centerline[midpoint] = { x: Number.NaN, y: Number.NaN };

    const entry = getPlanPieceGeometry(layout).get(piece.uid)!;
    for (const value of [entry.center.x, entry.center.y, entry.bounds.minX, entry.bounds.minY, entry.bounds.maxX, entry.bounds.maxY]) {
      expect(Number.isFinite(value)).toBe(true);
    }
    expect(entry.center.x).toBeGreaterThanOrEqual(entry.bounds.minX - 1e-6);
    expect(entry.center.x).toBeLessThanOrEqual(entry.bounds.maxX + 1e-6);
    expect(entry.center.y).toBeGreaterThanOrEqual(entry.bounds.minY - 1e-6);
    expect(entry.center.y).toBeLessThanOrEqual(entry.bounds.maxY + 1e-6);
  });

  it("核心布局的中心线容器损坏时回退到包围盒中心，不让标注渲染抛错", () => {
    const piece = createPiece("rainbow-changer", { uid: "bad-centerline" });
    const layout = buildLayout({ ...createTrack(), pieces: [piece] });
    (layout.pieces[0]!.samples as unknown as { centerline: unknown }).centerline = null;
    // 破坏 plan footprint 的中点，迫使 getPlanPieceGeometry 走核心布局回退分支。
    const module = getPlanLayout(layout).modules[0]!;
    module.centerline[Math.floor(module.centerline.length / 2)] = { x: Number.NaN, y: Number.NaN };

    let entry: { center: { x: number; y: number }; bounds: { minX: number; maxX: number; minY: number; maxY: number } } | undefined;
    expect(() => { entry = getPlanPieceGeometry(layout).get(piece.uid); }).not.toThrow();
    expect(entry).toBeDefined();
    for (const value of [entry!.center.x, entry!.center.y, entry!.bounds.minX, entry!.bounds.maxX, entry!.bounds.minY, entry!.bounds.maxY]) {
      expect(Number.isFinite(value)).toBe(true);
    }
  });
});
