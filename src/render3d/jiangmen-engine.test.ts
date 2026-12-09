import { describe, expect, it } from "vitest";
import { getCatalog } from "@/core/catalog";
import { buildLayout } from "@/core/geom";
import { createPiece, createTrack } from "@/core/model/factory";
import { buildPiecePreviewLayout } from "@/core/piece-preview";
import { buildTrackModules, buildVisualScene } from "./jiangmen-engine";

const layoutOf = (...ids: string[]) => {
  const base = createTrack();
  return buildLayout({ ...base, pieces: ids.map((id) => createPiece(id)) });
};

describe("江门四驱联盟 Canvas 适配", () => {
  it("目录中每个零件都能映射到赛道模块", () => {
    const layout = layoutOf("start", "straight-full", "bank-30", "rainbow-changer", "cliff-15");
    const modules = buildTrackModules(layout);
    expect(modules.map((module) => module.catalogId)).toEqual(["start", "straight-full", "slope-30", "rainbow-changer", "jump-15cm"]);
  });

  it("几何求解器能把顺序拼接的模块接起来并生成面", () => {
    const layout = layoutOf("start", "straight-full", "bank-30", "bank-straight-30", "straight-full");
    const visual = buildVisualScene(layout);
    expect(visual.faces.length).toBeGreaterThan(100);
    expect(visual.faces.some((face) => face.type === "road")).toBe(true);
    expect(visual.ground.length).toBeGreaterThan(0);
  });

  it("家族色保留数据库取色，高度色改用项目全局海拔着色", () => {
    const layout = layoutOf("start", "straight-full", "bank-30", "bank-straight-30", "straight-full");
    const roadColors = (mode: "family" | "height") =>
      buildVisualScene(layout, mode).faces.filter((face) => face.type === "road").map((face) => face.color);
    const family = roadColors("family");
    const height = roadColors("height");
    expect(family).not.toEqual(height);
    expect(family.some((color) => color.toLowerCase() === "#f6f5f0")).toBe(true);
  });

  it("图鉴里的每个零件都能单独生成 Canvas 场景", () => {
    for (const def of getCatalog(5)) {
      const visual = buildVisualScene(buildPiecePreviewLayout(def));
      expect(visual.moduleCount, def.id).toBe(1);
      expect(visual.faces.some((face) => face.type === "road"), def.id).toBe(true);
    }
  });

  it("反接的坡道按本地入口高度换算", () => {
    const base = createTrack();
    const layout = buildLayout({
      ...base,
      pieces: [createPiece("start"), createPiece("bank-30", { reverse: true })],
    });
    const reversed = buildTrackModules(layout)[1];
    expect(reversed?.catalogId).toBe("slope-30");
    expect(reversed?.portsReversed).toBe(true);
    expect(reversed?.z).toBeLessThan(0);
  });
});
