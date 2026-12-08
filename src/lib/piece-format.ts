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
  return CATEGORY_LABELS[category];
}

/** 模块的家族名称 */
export function toneLabel(tone: PieceTone): string {
  return TONE_LABELS[tone];
}

/** 高度特征的文字描述，如「上坡 75 mm」「落差 150 mm」 */
export function heightLabel(def: PieceDef): string {
  const h = def.height;
  switch (h.kind) {
    case "flat":
      return "平";
    case "slope":
      return h.rise > 0 ? `上坡 ${h.rise} mm` : `下坡 ${-h.rise} mm`;
    case "hump":
      return `${h.peaks === 1 ? "单峰" : "双峰"} ${h.height} mm`;
    case "wave":
      return `波浪 ±${h.amplitude} mm × ${h.cycles}`;
    case "drop":
      return h.height === 0 ? "落到地面" : `落差 ${h.height} mm`;
    case "profile":
      return "自定义起伏";
  }
}

/** 横坡的文字描述，如「横坡 20°」 */
export function rollLabel(def: PieceDef): string | null {
  if (def.roll === undefined) return null;
  if (typeof def.roll === "number") return `横坡 ${def.roll}°`;
  return `横坡 ${def.roll.from}° → ${def.roll.to}°`;
}

/** 占地尺寸的文字描述 */
export function sizeLabel(def: PieceDef): string {
  return `${def.size.w} × ${def.size.h} cm`;
}

export function lengthLabel(def: PieceDef): string {
  return `${def.length} cm`;
}

/**
 * 成对使用的模块给出组合提示，其他模块返回 null。
 * - 横坡引入段（路面从水平转到 N°）与引出段（转回水平）要成对出现
 * - 上坡与下坡要成对出现
 */
export function pairingHint(def: PieceDef): string | null {
  const roll = def.roll;
  if (roll && typeof roll !== "number" && (roll.from === 0 || roll.to === 0) && roll.from !== roll.to) {
    return roll.from === 0 ? "横坡引入段：引入段 → 横坡弯道 → 引出段，成对使用" : "横坡引出段：接在横坡弯道后面，把路面转回水平";
  }
  if (def.height.kind === "slope") {
    return def.height.rise > 0 ? "上坡：坡头 → ··· → 坡尾，成对使用" : "下坡：接在坡头之后，把路面降回原高度";
  }
  return null;
}
