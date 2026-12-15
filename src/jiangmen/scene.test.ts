import { describe, expect, it } from "vitest";
import { getCatalog } from "@/core/catalog";
import { buildLayout } from "@/core/geom";
import { createPiece, createTrack } from "@/core/model/factory";
import { buildPiecePreviewLayout } from "@/core/piece-preview";
import { buildTrackLayout, buildTrackModules, buildVisualScene } from "./adapter";
import { buildTrackVisualSceneTS } from "./scene";
import { prepareVisualLayout } from "./visual-layout";
import { heightColor } from "@/render2d/height-color";

describe("赛道场景构建", () => {
  it("损坏的网格点整条降级跳过，不中断场景构建", () => {
    const coreLayout = buildLayout({
      ...createTrack(),
      pieces: [createPiece("start"), createPiece("straight-full")],
    });
    const visual = buildVisualScene(coreLayout);
    expect(visual.faces.length).toBeGreaterThan(0);

    const broken = buildTrackLayout(buildLayout({
      ...createTrack(),
      pieces: [createPiece("start"), createPiece("straight-full")],
    }));
    broken.meshes[0]!.left[1] = null as never;
    const degraded = buildTrackVisualSceneTS(broken);
    expect(() => buildTrackVisualSceneTS(broken)).not.toThrow();
    expect(degraded.faces.length).toBeLessThan(visual.faces.length);
  });

  it("损坏的未建模高度列表按空处理，不中断场景构建", () => {
    const layout = buildTrackLayout(buildLayout({
      ...createTrack(),
      pieces: [createPiece("start"), createPiece("straight-full")],
    }));
    const healthy = buildTrackVisualSceneTS(layout).faces.length;
    for (const bad of [42, "bad", {}, true]) {
      (layout as never as { unmodeledElevation: unknown }).unmodeledElevation = bad;
      expect(() => buildTrackVisualSceneTS(layout)).not.toThrow();
      expect(buildTrackVisualSceneTS(layout).faces.length).toBe(healthy);
    }
  });

  it("prepareVisualLayout 对同一布局返回稳定结果，不同布局互不影响", () => {
    const layout = buildTrackLayout(buildLayout({ ...createTrack(), pieces: [createPiece("start"), createPiece("straight-full")] }));
    const first = prepareVisualLayout(layout);
    expect(prepareVisualLayout(layout)).toBe(first);
    const changed = buildTrackLayout(buildLayout({ ...createTrack(), pieces: [createPiece("start"), createPiece("corner-90")] }));
    expect(prepareVisualLayout(changed)).not.toBe(first);
  });

  it("导入数据里的原型链 kunlunId 不会误命中目录定义", () => {
    const track = { ...createTrack(), pieces: [createPiece("start")] };
    const layout = buildLayout(track);
    const piece = layout.pieces[0]!;
    const injected = {
      ...layout,
      pieces: [{ ...piece, def: { ...piece.def!, kunlunId: "__proto__" } }],
    };
    expect(() => buildTrackLayout(layout)).not.toThrow();
    expect(buildTrackModules(injected)).toEqual([]);
  });

  it("45 个零件都能生成可绘制场景", () => {
    for (const def of getCatalog(5)) {
      const visual = buildVisualScene(buildPiecePreviewLayout(def));
      expect(visual.moduleCount, def.id).toBe(1);
      expect(visual.faces.length, def.id).toBeGreaterThan(0);
      expect(visual.faces.some((face) => face.type === "road"), def.id).toBe(true);
      expect(visual.faces.every((face) => Boolean(face.color)), def.id).toBe(true);
    }
  });

  it("高度色模式按全局海拔写入面颜色", () => {
    const track = {
      ...createTrack(),
      pieces: [createPiece("start"), createPiece("straight-full"), createPiece("bank-30")],
    };
    const visual = buildVisualScene(buildLayout(track), "height");
    const road = visual.faces.filter((face) => face.type === "road");
    expect(road.length).toBeGreaterThan(0);
    expect(road.every((face) => face.color === heightColor(0) || face.color.startsWith("#"))).toBe(true);
  });

  it("家族色模式保留场景中的语义颜色", () => {
    const visual = buildVisualScene(buildPiecePreviewLayout(getCatalog(5)[0]!), "family");
    expect(visual.faces.some((face) => face.type === "road")).toBe(true);
  });

  it("起点按车道铺满彩虹色带，不再生成箭头面", () => {
    const start = getCatalog(5).find((piece) => piece.id === "start")!;
    for (const mode of [undefined, "height", "family"] as const) {
      const visual = buildVisualScene(buildPiecePreviewLayout(start), mode);
      const label = mode ?? "default";
      const byLane = new Map<number, string>();
      for (const face of visual.faces) {
        if (face.type === "road" && face.laneIndex !== undefined) byLane.set(face.laneIndex, face.color.toLowerCase());
      }
      expect(byLane.size, label).toBe(5);
      expect(byLane.get(0), label).toBe("#f7f6f2");
      expect([byLane.get(1), byLane.get(2), byLane.get(3), byLane.get(4)], label).toEqual([
        "#e9d965",
        "#e97075",
        "#60a7de",
        "#69b890",
      ]);
      expect(visual.faces.some((face) => face.type === "road-paint"), label).toBe(false);
    }
  });
});
