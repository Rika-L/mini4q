import raw from "./data/catalog.json";
import type { KLCatalogDef } from "@/kunlun";

/** 从昆仑原始目录导出的 45 个五轨定义，字段保持原样 */
export const catalog = raw as unknown as Record<string, KLCatalogDef>;

export function getDefinition(id: string): KLCatalogDef | undefined {
  return catalog[id];
}

export const catalogIds = Object.keys(catalog);
