/**
 * 按路面高度给模块着色，并给出图例。
 *
 * 高度每上升一个坡道（75 mm）换一档颜色，300 mm 以上档位放宽，
 * 这样常见的立体交叉赛道（一层、两层、三层）各自一眼可辨。
 * 单位：毫米。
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
  color: string;
}

export const HEIGHT_BANDS: HeightBand[] = [
  { max: 0, short: "0", label: "0 mm · 地面", color: "#e2e8f0" },
  { max: 75, short: "1–75", label: "1～75 mm", color: "#fde68a" },
  { max: 150, short: "76–150", label: "76～150 mm", color: "#fdba74" },
  { max: 300, short: "151–300", label: "151～300 mm", color: "#fb923c" },
  { max: 600, short: "301–600", label: "301～600 mm", color: "#f87171" },
  { max: Number.POSITIVE_INFINITY, short: ">600", label: "600 mm 以上", color: "#a78bfa" },
];

/** 高度所在档位的序号；低于地面的高度按地面处理 */
export function heightBandIndex(z: number): number {
  const index = HEIGHT_BANDS.findIndex((band) => z <= band.max);
  return index < 0 ? HEIGHT_BANDS.length - 1 : Math.max(0, index);
}

/** 高度对应的颜色 */
export function heightColor(z: number): string {
  return HEIGHT_BANDS[heightBandIndex(z)].color;
}

/** 图例文字：某一高度落在哪一档 */
export function heightBandLabel(z: number): string {
  return HEIGHT_BANDS[heightBandIndex(z)].label;
}
