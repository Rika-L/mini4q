import raw from "./data/catalog.json";
import { CUSTOM_CATALOG } from "./custom-pieces";
import type { KLCatalogDef } from "./types";

/** 昆仑数据库零件 + 程序化自定义零件（日本杯自制赛段） */
export const catalog = {
  ...(raw as unknown as Record<string, KLCatalogDef>),
  ...CUSTOM_CATALOG,
};

export function getDefinition(id: string): KLCatalogDef | undefined {
  // catalog 由 JSON 反序列化成普通对象；原型链键会取到继承成员而非 undefined，
  // 让调用方拿到看似有效却缺字段的「定义」。
  return Object.prototype.hasOwnProperty.call(catalog, id) ? catalog[id] : undefined;
}

export const catalogIds = Object.keys(catalog);
