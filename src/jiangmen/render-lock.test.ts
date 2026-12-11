import { describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import { getCatalog } from "@/core/catalog";
import { buildLayout } from "@/core/geom";
import { createPiece, createTrack } from "@/core/model/factory";
import { buildPiecePreviewLayout } from "@/core/piece-preview";
import { buildVisualScene, buildTrackLayout } from "./adapter";
import { PLAN_CATALOG } from "./plan-footprint";

/** 用摘要锁定场景数据，避免把上百万行几何明细写进快照文件。 */
function digest(value: unknown): string {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex");
}

describe("jiangmen render data lock", () => {
  it("all 45 pieces produce stable scene data", () => {
    const snapshot: Record<string, string> = {};
    for (const def of getCatalog(5)) {
      const layout = buildPiecePreviewLayout(def);
      snapshot[def.id] = digest({
        visual: buildVisualScene(layout),
        solved: {
          modules: buildTrackLayout(layout, PLAN_CATALOG).modules,
          meshes: buildTrackLayout(layout, PLAN_CATALOG).meshes,
        },
      });
    }
    expect(snapshot).toMatchSnapshot();
  }, 20000);

  it("mixed track produces stable scene data", () => {
    const track = {
      ...createTrack(),
      pieces: ["start", "straight-full", "corner-90", "rainbow-changer", "bank-30", "cliff-15"].map((id, index) =>
        createPiece(id, { uid: `piece-${index}` }),
      ),
    };
    const layout = buildLayout(track);
    expect(digest({ visual: buildVisualScene(layout), solved: buildTrackLayout(layout, PLAN_CATALOG) })).toMatchSnapshot();
  });
});
