import { describe, expect, it } from "vitest";
import { analyzeTrack } from "@/core/geom";
import type { Track } from "@/core/model/types";
import { buildTrackLayout, CM_TO_UNITS } from "@/jiangmen/adapter";
import { PLAN_CATALOG } from "@/jiangmen/plan-footprint";
import { imageLayout, renderedBounds } from "./export";
import { fitCamera } from "./camera";

const track: Track = {
  version: 1,
  id: "export-bounds",
  name: "高赛道",
  rails: 5,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
  pieces: [
    { uid: "0", defId: "start", turn: 0, flip: false },
    { uid: "1", defId: "curve-90", turn: 0, flip: false },
    { uid: "2", defId: "straight-full", turn: 0, flip: false },
    { uid: "3", defId: "curve-90", turn: 0, flip: false },
    { uid: "4", defId: "rainbow-changer", turn: 0, flip: false, free: { x: 0, y: 300, heading: 0 } },
  ],
};

describe("导出图片取景边界", () => {
  it("画布包含渲染足迹，底部不被裁切", () => {
    const layout = analyzeTrack(track).layout;
    const klLayout = buildTrackLayout(layout, PLAN_CATALOG);
    const core = layout.stats.bounds;
    let minX = core.minX;
    let maxX = core.maxX;
    let minY = core.minY;
    let maxY = core.maxY;
    for (const mesh of klLayout.meshes) {
      for (const point of mesh.points ?? []) {
        minX = Math.min(minX, point.x / CM_TO_UNITS);
        maxX = Math.max(maxX, point.x / CM_TO_UNITS);
        minY = Math.min(minY, point.y / CM_TO_UNITS);
        maxY = Math.max(maxY, point.y / CM_TO_UNITS);
      }
    }
    const bounds = { minX, maxX, minY, maxY };
    const image = imageLayout(bounds, 1600, 60, true);
    const camera = fitCamera(bounds, image.width, image.contentHeight, 60);
    const bottom = image.contentHeight / 2 + (maxY - camera.y) * camera.scale;
    expect(bottom).toBeLessThanOrEqual(image.contentHeight - 60 + 1);
    const top = image.contentHeight / 2 + (minY - camera.y) * camera.scale;
    expect(top).toBeGreaterThanOrEqual(60 - 1);
  });
});

describe("renderedBounds", () => {
  it("corrupted core bounds do not poison the finite rendered footprint", () => {
    const layout = analyzeTrack(track).layout;
    const corrupted = {
      ...layout,
      stats: {
        ...layout.stats,
        bounds: { minX: Number.NaN, maxX: Number.NaN, minY: Number.POSITIVE_INFINITY, maxY: Number.NEGATIVE_INFINITY },
      },
    };
    const bounds = renderedBounds(corrupted);
    for (const value of [bounds.minX, bounds.maxX, bounds.minY, bounds.maxY]) {
      expect(Number.isFinite(value)).toBe(true);
    }
    expect(bounds.maxX).toBeGreaterThan(bounds.minX);
    expect(bounds.maxY).toBeGreaterThan(bounds.minY);
  });

  it("损坏的统计或包围盒容器不会让导出取景抛错", () => {
    const layout = analyzeTrack(track).layout;
    const corrupted = [
      { ...layout, stats: null },
      { ...layout, stats: { ...layout.stats, bounds: null } },
    ];
    for (const candidate of corrupted) {
      let bounds: ReturnType<typeof renderedBounds> | undefined;
      expect(() => { bounds = renderedBounds(candidate as never); }).not.toThrow();
      expect(bounds).toBeDefined();
      for (const value of [bounds!.minX, bounds!.maxX, bounds!.minY, bounds!.maxY]) {
        expect(Number.isFinite(value)).toBe(true);
      }
    }
  });
});
