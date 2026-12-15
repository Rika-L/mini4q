import { getPieceDef } from "@/core/catalog";
import { buildPiecePreviewLayout } from "@/core/piece-preview";
import type { PieceDef } from "@/core/model/types";
import { buildVisualScene, type KLVisualScene } from "@/jiangmen";

/**
 * 图鉴列表共用的单零件江门场景缓存：Canvas 缩略图与等轴测缩略图只需要同一份
 * 静态场景，避免几十张卡片对同一模块重复求解。
 */
const visualCache = new Map<string, KLVisualScene | null>();

export function getPieceVisual(defId: string): KLVisualScene | null {
  if (visualCache.has(defId)) return visualCache.get(defId)!;
  const def: PieceDef | undefined = getPieceDef(defId);
  const visual = def ? buildVisualScene(buildPiecePreviewLayout(def)) : null;
  visualCache.set(defId, visual);
  return visual;
}
