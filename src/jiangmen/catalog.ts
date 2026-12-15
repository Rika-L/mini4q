import raw from "./data/catalog.json";
import type { KLCatalogDef } from "./types";

/** 45 个五轨定义 + 1 个编辑器扩展起点（start-120），字段保持原样 */
export const catalog = raw as unknown as Record<string, KLCatalogDef>;

export function getDefinition(id: string): KLCatalogDef | undefined {
  // catalog 由 JSON 反序列化成普通对象；原型链键会取到继承成员而非 undefined，
  // 让调用方拿到看似有效却缺字段的「定义」。
  return Object.prototype.hasOwnProperty.call(catalog, id) ? catalog[id] : undefined;
}

export const catalogIds = Object.keys(catalog);
