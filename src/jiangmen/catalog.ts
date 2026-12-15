import raw from "./data/catalog.json";
import { CUSTOM_CATALOG } from "./custom-pieces";
import type { KLCatalogDef } from "./types";

/** 昆仑数据库零件 + 程序化自定义零件（日本杯自制赛段） */
export const catalog = {
  ...(raw as unknown as Record<string, KLCatalogDef>),
  ...CUSTOM_CATALOG,
};

export function getDefinition(id: string): KLCatalogDef | undefined {
  return catalog[id];
}

export const catalogIds = Object.keys(catalog);
