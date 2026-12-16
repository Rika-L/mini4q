import { getPieceDef } from "@/core/catalog";
import { buildPiecePreviewLayout } from "@/core/piece-preview";
import type { PieceDef } from "@/core/model/types";
import { buildVisualScene, type KLVisualScene } from "@/jiangmen";

/**
 * 图鉴列表共用的单零件江门场景缓存：Canvas 缩略图与等轴测缩略图只需要同一份
 * 静态场景，避免几十张卡片对同一模块重复求解。
 */
const visualCache = new Map<string, KLVisualScene | null>();

/** 复用视觉场景缓存；异常容器或坏项直接回退到创建函数，不让图鉴整页渲染失败。 */
export function cachedPieceVisual(
  cache: Map<string, KLVisualScene | null>,
  defId: string,
  create: () => KLVisualScene | null,
): KLVisualScene | null {
  if (!(cache instanceof Map)) return create();
  if (typeof defId !== "string" || defId.length === 0) return create();
  const cached = cache.get(defId);
  if (cached && typeof cached === "object") return cached;
  const created = create();
  const visual = created && typeof created === "object" ? created : null;
  cache.set(defId, visual);
  return visual;
}

export function getPieceVisual(defId: string): KLVisualScene | null {
  return cachedPieceVisual(visualCache, defId, () => {
    const def: PieceDef | undefined = getPieceDef(defId);
    return def ? buildVisualScene(buildPiecePreviewLayout(def)) : null;
  });
}
