import type { PieceDef } from "@/core/model/types";
import { buildPiecePreviewLayout } from "@/core/piece-preview";
import { drawTrack2DPreview } from "@/jiangmen";
import { buildTrackLayout } from "@/jiangmen/adapter";
import { PLAN_CATALOG } from "@/jiangmen/plan-footprint";
import type { KLLayout } from "@/jiangmen";

/**
 * 模块库缩略图也直接使用江门四驱联盟 2D 画法（drawTrack2DPreview），
 * 与画布上的模块形状、车道线、高度配色保持一致。
 */

const cache = new Map<string, KLLayout>();

export function drawJiangmenPieceThumbnail(
  ctx: CanvasRenderingContext2D,
  def: PieceDef,
  flip: boolean,
  width: number,
  height: number,
  dpr: number,
): void {
  const key = `${def.id}:${flip}`;
  let layout = cache.get(key);
  if (!layout) {
    layout = buildTrackLayout(buildPiecePreviewLayout(def, flip), PLAN_CATALOG);
    cache.set(key, layout);
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  drawTrack2DPreview(ctx, width, height, layout, PLAN_CATALOG, {
    showGrid: false,
    showConnections: false,
    showDifficultyLabels: false,
    overlay: false,
    emptyState: false,
    selectedModuleId: "",
    replacementTargetIds: [],
    padding: 0.08,
  });
}
