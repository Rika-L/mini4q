/**
 * 按路面高度给模块着色，并给出图例。
 *
 * 高度色是连续的：在锚点之间线性插值，任意高度都有不同的颜色。
 * 这样不足一个坡道高差（75 mm）、超过一个高差、以及叠三层坡（225 mm）
 * 都能一眼区分。锚点只是取色的参考，不再是跳变的档位。单位：毫米。
 */

/** 默认配色：按高度着色，让不同高度的模块一眼可辨；家族色仍可手动切换 */
export const DEFAULT_COLOR_MODE = "height" as const;

export interface HeightBand {
  /** 这一档的最高高度（含），Infinity 表示不设上限 */
  max: number;
  /** 图例上的文字 */
  label: string;
  /** 窄屏图例上的简短文字 */
  short: string;
  /** 这一档的颜色，同时作为连续渐变的锚点色 */
  color: string;
}

/**
 * 渐变锚点，max 同时表示该锚点对应的高度。
 * 标签只写高度，不用「一层/两层」描述——那些说法来自旧的 75mm 一层规范，
 * 现在零件已对齐昆仑（20/30/45/60° 坡 = 105.8/160.8/248.5/346.4 mm），层数说法对不上。
 * 锚点本身仍按 0/75/150/300/600 分段，作为连续渐变的参考刻度，不是跳变档位。
 */
export const HEIGHT_BANDS: HeightBand[] = [
  { max: 0, short: "0", label: "0 mm · 地面", color: "#e2e8f0" },
  { max: 75, short: "75", label: "0～75 mm", color: "#fde68a" },
  { max: 150, short: "150", label: "75～150 mm", color: "#fdba74" },
  { max: 300, short: "300", label: "150～300 mm", color: "#fb923c" },
  { max: 600, short: "600", label: "300～600 mm", color: "#f87171" },
  { max: Number.POSITIVE_INFINITY, short: ">600", label: "600 mm 以上", color: "#a78bfa" },
];

/** 色带顶端高度（mm）：最后一档封顶到这里，超过后保持最后一档颜色 */
export const HEIGHT_SCALE_MAX = 900;

/** 渐变用的实心锚点：Infinity 换成 HEIGHT_SCALE_MAX，超过后保持最后一档颜色 */
const STOPS = HEIGHT_BANDS.map((band) => ({
  z: Number.isFinite(band.max) ? band.max : HEIGHT_SCALE_MAX,
  color: band.color,
}));
const FIRST_STOP = STOPS[0]!;
const STOP_COUNT = STOPS.length;
const LAST_STOP = STOPS[STOP_COUNT - 1]!;

/** 预解析的 RGB 锚点：场景构建会对数万个面逐点取色，避免每次 parseInt */
const RGB_STOPS = STOPS.map((stop) => hexToRgb(stop.color));

/** 把 0~255 的分量转成两位十六进制，避免 Math.round + padStart 的分配 */
const HEX_DIGITS = "0123456789abcdef";
function byteToHex(value: number): string {
  const byte = Math.max(0, Math.min(255, Math.round(value)));
  return HEX_DIGITS[byte >> 4]! + HEX_DIGITS[byte & 15]!;
}

function hexToRgb(hex: string): [number, number, number] {
  const value = Number.parseInt(hex.slice(1), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

/** 高度所在档位的序号；低于地面的高度按地面处理 */
export function heightBandIndex(z: number): number {
  if (!Number.isFinite(z)) return 0;
  const count = HEIGHT_BANDS.length;
  for (let index = 0; index < count; index++) {
    if (z <= HEIGHT_BANDS[index]!.max) return Math.max(0, index);
  }
  return count - 1;
}

/**
 * 高度对应的颜色：相邻锚点之间按高度线性插值。
 * 因此 0、60、75、150、225 mm 的颜色都不同，叠几层坡就能区分几层。
 */
const HEIGHT_COLOR_CACHE_LIMIT = 2048;
const heightColorCache = new Map<number, string>();
export function heightColor(z: number): string {
  if (!Number.isFinite(z)) return FIRST_STOP.color;
  // 地面以下与色带顶端是两个常量区间，先于缓存判断直接返回，避免大量边界高度反复查缓存。
  if (z <= FIRST_STOP.z) return FIRST_STOP.color;
  if (z >= LAST_STOP.z) return LAST_STOP.color;
  const cached = heightColorCache.get(z);
  if (cached !== undefined) return cached;
  for (let i = 1; i < STOP_COUNT; i++) {
    const lower = STOPS[i - 1]!;
    const upper = STOPS[i]!;
    if (z > upper.z) continue;
    const ratio = (z - lower.z) / (upper.z - lower.z);
    const a = RGB_STOPS[i - 1]!;
    const b = RGB_STOPS[i]!;
    const color = `#${byteToHex(a[0] + (b[0] - a[0]) * ratio)}${byteToHex(a[1] + (b[1] - a[1]) * ratio)}${byteToHex(a[2] + (b[2] - a[2]) * ratio)}`;
    if (heightColorCache.size >= HEIGHT_COLOR_CACHE_LIMIT) {
      const oldest = heightColorCache.keys().next().value;
      if (oldest !== undefined) heightColorCache.delete(oldest);
    }
    heightColorCache.set(z, color);
    return color;
  }
  return LAST_STOP.color;
}

/** 图例文字：某一高度落在哪一档 */
export function heightBandLabel(z: number): string {
  return HEIGHT_BANDS[heightBandIndex(z)].label;
}

/** 图例的渐变色带：按各锚点的高度占整个色带的比例排列 */
export const HEIGHT_GRADIENT_CSS = `linear-gradient(to top, ${STOPS.map((stop) => {
  const ratio = (stop.z - FIRST_STOP.z) / (LAST_STOP.z - FIRST_STOP.z);
  return `${stop.color} ${ratio * 100}%`;
}).join(", ")})`;
