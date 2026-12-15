import kunlunPieceData from "./kunlun-piece-data.json";

/**
 * 我方零件 → 昆仑四驱「赛道数据库正式版 V2」五轨模块的对应关系。
 *
 * 这是 Canvas 视图的对照表：零件的平面/高度几何仍由我们自己的内核生成（2D、3D 共用），
 * Canvas 视图用昆仑的引擎按这里的模块 id 重画同一条赛道。
 * 反向连接是模块实例上的属性，不在这里配置。
 */
export interface KunlunMatch {
  id: string;
}

export interface KunlunPieceSpec {
  db: string;
  label: string;
  cat: string;
  lenMm: number;
  widMm: number;
  trackMm: number;
  kind: string;
  angle: number;
  peak: number;
  delta: number;
  out: [number, number, number];
  elev: number[];
}

/** 零件规格（45 个昆仑模块 + 1 个编辑器扩展起点），只保留与本工程对齐需要的字段 */
export const KUNLUN_PIECES = kunlunPieceData as unknown as Record<string, KunlunPieceSpec>;

const MATCHES: Record<string, KunlunMatch> = {
  start: { id: "start" },
  "start-120": { id: "start-120" },
  "straight-quarter": { id: "straight-quarter" },
  "straight-half": { id: "straight-half" },
  "straight-full": { id: "straight-full" },
  "straight-100": { id: "straight-100" },
  "corner-45": { id: "curve-45" },
  "corner-90": { id: "curve-90" },
  "corner-digital": { id: "digital-curve" },
  "bank-20": { id: "ramp-half" },
  "bank-30": { id: "slope-30" },
  "bank-45": { id: "slope-45" },
  "bank-60": { id: "slope-60" },
  "bank-straight-20": { id: "bank-straight-20" },
  "bank-straight-30": { id: "bank-straight-30" },
  "bank-straight-45": { id: "bank-straight-45" },
  "bank-straight-60": { id: "bank-straight-60" },
  "bank-corner-20": { id: "bank-curve-20" },
  "bank-corner-30": { id: "bank-curve-30" },
  "bank-corner-45": { id: "bank-curve-45" },
  "bank-corner-60": { id: "bank-curve-60" },
  "overpass-changer": { id: "crossover" },
  "rainbow-changer": { id: "rainbow-changer" },
  "lightning-dragon-changer": { id: "lightning-loop" },
  "small-ab": { id: "local-small-ba" },
  "big-ab": { id: "local-ab" },
  wave: { id: "wave" },
  lightning: { id: "lightning-straight" },
  gourd: { id: "gourd" },
  "saddle-9": { id: "local-nine-degree" },
  "saddle-11": { id: "saddle-11" },
  "xl-saddle": { id: "xl-saddle" },
  dragonback: { id: "local-longji" },
  mountain: { id: "mountain" },
  "mountain-waterfall": { id: "waterfall" },
  "s-slope": { id: "s-slope" },
  "stereo-wave": { id: "vertical-wave" },
  "stereo-wave-1-3": { id: "vertical-wave-quarter" },
  "twist-cw-up": { id: "local-half-spin" },
  "twist-cw-down": { id: "local-half-spin-down" },
  "twist-ccw-up": { id: "half-spin-ccw" },
  "twist-ccw-down": { id: "local-half-spin-down-ccw" },
  "cliff-ground": { id: "jump" },
  "cliff-15": { id: "jump-15cm" },
  "cliff-30": { id: "jump-30cm" },
  mantou: { id: "local-gai-zongman" },
};

/** 取零件对应的昆仑模块；没有对应模块时返回 undefined */
export function kunlunMatch(defId: string): KunlunMatch | undefined {
  const hasMatch = Object.prototype.hasOwnProperty.call(MATCHES, defId);
  const match = hasMatch ? MATCHES[defId] : undefined;
  if (match) return match;
  // 程序化自定义零件（日本杯自制赛段）在江门内核里注册为同名模块
  if (CUSTOM_PIECE_IDS.has(defId)) return { id: defId };
  return Object.prototype.hasOwnProperty.call(KUNLUN_PIECES, defId) ? { id: defId } : undefined;
}

/** 不在昆仑零售数据库、由江门内核程序化生成的零件 id */
const CUSTOM_PIECE_IDS = new Set(["musasabi-changer"]);

/** 所有映射的目标都必须存在于昆仑五轨目录里 */
export function kunlunMatchIssues(): string[] {
  return Object.entries(MATCHES)
    .filter(([, match]) => !KUNLUN_PIECES[match.id])
    .map(([defId, match]) => `${defId} -> ${match.id}`);
}
