import raw from "./data/catalog.json";
import type { KLCatalogDef } from "./types";

/** 45 个昆仑五轨定义 + 1 个编辑器扩展起点（start-120），字段保持原样 */
export const catalog = raw as unknown as Record<string, KLCatalogDef>;

export function getDefinition(id: string): KLCatalogDef | undefined {
  return catalog[id];
}

export const catalogIds = Object.keys(catalog);
