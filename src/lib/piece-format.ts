import type { PieceDef, PieceTone } from "@/core/model/types";

const CATEGORY_LABELS: Record<PieceDef["category"], string> = {
  straight: "直道",
  corner: "弯道",
  challenge: "难点",
};

const TONE_LABELS: Record<PieceTone, string> = {
  base: "基础",
  slope: "坡道",
  bank: "横坡",
  wave: "起伏",
  twist: "立体",
  changer: "换道",
  cliff: "断崖",
};

/** 模块的类别名称 */
export function categoryLabel(category: PieceDef["category"]): string {
  return Object.prototype.hasOwnProperty.call(CATEGORY_LABELS, category) ? CATEGORY_LABELS[category] : "";
}

/** 模块的家族名称 */
export function toneLabel(tone: PieceTone): string {
  return Object.prototype.hasOwnProperty.call(TONE_LABELS, tone) ? TONE_LABELS[tone] : "";
}

/** 高度特征的文字描述，如「上坡 75 mm」「落差 150 mm」 */
export function heightLabel(def: PieceDef): string {
  const h = def.height;
  // 导入赛道或自定义零件可能携带缺失/非对象的 height；直接读 h.kind 会抛 TypeError
  // 中断零件库与详情面板渲染，统一按「自定义起伏」降级。
  if (!h || typeof h !== "object") return "自定义起伏";
  switch (h.kind) {
    case "flat":
      return "平";
    case "slope":
      if (!Number.isFinite(h.rise)) return "平";
      if (h.rise > 0) return `上坡 ${h.rise} mm`;
      if (h.rise < 0) return `下坡 ${-h.rise} mm`;
      return "平";
    case "hump":
      if (!Number.isFinite(h.height)) return "自定义起伏";
      return `${h.peaks === 1 ? "单峰" : "双峰"} ${h.height} mm`;
    case "wave":
      if (!Number.isFinite(h.amplitude) || !Number.isFinite(h.cycles)) return "自定义起伏";
      return `波浪 ±${h.amplitude} mm × ${h.cycles}`;
    case "drop":
      if (!Number.isFinite(h.height)) return "落到地面";
      return h.height === 0 ? "落到地面" : `落差 ${h.height} mm`;
    case "profile":
      return "自定义起伏";
    default:
      return "自定义起伏";
  }
}

/** 横坡的文字描述，如「横坡 20°」 */
export function rollLabel(def: PieceDef): string | null {
  if (def.roll === undefined) return null;
  if (typeof def.roll === "number") {
    if (!Number.isFinite(def.roll)) return null;
    return `横坡 ${def.roll}°`;
  }
  if (!def.roll || typeof def.roll !== "object") return null;
  const { from, to } = def.roll;
  if (!Number.isFinite(from) || !Number.isFinite(to)) return null;
  return `横坡 ${from}° → ${to}°`;
}

/** 高度与横坡的合并描述；横坡缺失时只返回高度。 */
export function heightRollLabel(def: PieceDef, separator: string): string {
  const height = heightLabel(def);
  const roll = rollLabel(def);
  return roll ? `${height}${separator}${roll}` : height;
}

/** 占地尺寸的文字描述 */
export function sizeLabel(def: PieceDef): string {
  const size = def.size;
  // 导入赛道或自定义零件可能携带缺失/非对象的 size；解构会抛 TypeError
  // 中断零件库与详情面板渲染，统一按占位符降级。
  if (!size || typeof size !== "object") return "—";
  const { w, h } = size;
  if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) return "—";
  return `${w} × ${h} cm`;
}

export function lengthLabel(def: PieceDef): string {
  return Number.isFinite(def.length) && def.length > 0 ? `${def.length} cm` : "—";
}

/**
 * 模块的统一搜索文本：名称、id、家族、类别（中文/英文）与高度特征。
 * 图鉴与零件库共用，避免两处关键词集合漂移导致同一模块在一处能搜到、另一处搜不到。
 */
export function pieceSearchText(def: PieceDef): string {
  return `${def.name} ${def.id} ${toneLabel(def.tone)} ${categoryLabel(def.category)} ${def.category} ${heightLabel(def)}`.toLocaleLowerCase();
}

/** 按零件 id 预生成统一搜索文本索引，供零件库与图鉴共用，避免两处口径漂移。 */
export function pieceSearchIndex(defs: readonly PieceDef[]): Map<string, string> {
  return new Map(defs.map((def) => [def.id, pieceSearchText(def)]));
}

/**
 * 给需要额外操作的模块提示，其他模块返回 null。
 * 昆仑目录不分坡头/坡尾，坡道用工具栏的「反接」切换上下坡。
 */
export function pairingHint(def: PieceDef): string | null {
  // 零件定义可能来自损坏的导入/持久化目录；读取 kunlunId/roll 前校验容器，
  // null 会抛 TypeError，对象/数字被正则强制转成 "[object Object]"/"42"。
  if (!def || typeof def !== "object") return null;
  const kunlunId = typeof def.kunlunId === "string" ? def.kunlunId : "";
  if (kunlunId === "ramp-half" || /^slope-(20|30|45|60)$/.test(kunlunId)) {
    return "坡道：正接上坡，点工具栏「反接」从出口进入即为下坡；旋转只改朝向，不会改变上下坡。";
  }
  const roll = def.roll;
  if (roll && typeof roll !== "number" && (roll.from === 0 || roll.to === 0) && roll.from !== roll.to) {
    return roll.from === 0 ? "横坡引入段：接入带横坡的弯道之前使用" : "横坡引出段：接在带横坡的弯道之后使用";
  }
  return null;
}
