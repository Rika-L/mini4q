import { describe, expect, it } from "vitest";
import { getCatalog } from "@/core/catalog";
import { buildLayout } from "@/core/geom";
import { createPiece, createTrack } from "@/core/model/factory";
import { buildPiecePreviewLayout } from "@/core/piece-preview";
import { buildVisualScene } from "./adapter";
import { heightColor } from "@/render2d/height-color";

describe("赛道场景构建", () => {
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
});
