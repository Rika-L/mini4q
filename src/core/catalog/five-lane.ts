import type { PieceDef } from "../model/types";

/**
 * 五轨零件目录。
 *
 * 来源为 spec 的数据取自 Mini4WD Online Track Editor 的零件规范
 * （https://mini4wd-track-editor.pimentoso.com/ ，MIT 许可）。
 * 来源为 estimate 的模块只出现在竞品截图中，规范站点没有对应数据，
 * 尺寸按名称和同类零件估算，需要用实物数据校准。
 *
 * 单位：厘米、毫米、度；官方圈长为米。
 */

/** 五轨总宽（厘米） */
export const FIVE_LANE_WIDTH = 60;
/** 相邻车道中心间距（厘米），换道器横移一个车道位的距离 */
export const LANE_PITCH = 12;
/** 45° 与 90° 弯道的中心线半径（厘米） */
export const CORNER_RADIUS = 60;
/** 坡道高差（毫米），规范站点标注为暂定值 */
export const SLOPE_RISE = 75;
/** 成对使用的横坡引入段长度（厘米） */
export const BANK_LENGTH = 54;

const round2 = (value: number) => Math.round(value * 100) / 100;
const round1 = (value: number) => Math.round(value * 10) / 10;

/** 规范内模块：官方圈长使用规范值 */
function spec(def: Omit<PieceDef, "source">): PieceDef {
  return { ...def, source: "spec" };
}

/** 规范外模块：官方圈长按「中心线长度 × 5 条车道」估算 */
function estimate(def: Omit<PieceDef, "source" | "lapLength">): PieceDef {
  return { ...def, lapLength: round2((def.length * 5) / 100), source: "estimate" };
}

const flat = { kind: "flat" } as const;
const line = (length: number) => ({ kind: "line", length }) as const;
const arc = (radius: number, angle: number) => ({ kind: "arc", radius, angle }) as const;
const sCurve = (length: number, shift: number) => ({ kind: "s", length, shift }) as const;

const straight = (id: string, name: string, length: number, extra: Partial<PieceDef> = {}): PieceDef =>
  spec({
    id,
    name,
    category: "straight",
    size: { w: length, h: FIVE_LANE_WIDTH },
    length,
    lapLength: round2((length * 5) / 100),
    path: line(length),
    height: flat,
    tone: "base",
    ...extra,
  });

/** 占地尺寸取规范站点的零件底板尺寸（厘米） */
const corner = (
  id: string,
  name: string,
  radius: number,
  angle: number,
  lapLength: number,
  size: { w: number; h: number },
  extra: Partial<PieceDef> = {},
): PieceDef => {
  const length = (radius * angle * Math.PI) / 180;
  return spec({
    id,
    name,
    category: "corner",
    size,
    length: round1(length),
    lapLength,
    path: arc(radius, angle),
    height: flat,
    tone: "base",
    ...extra,
  });
};

const slope = (id: string, name: string, length: number, rise: number, extra: Partial<PieceDef> = {}): PieceDef =>
  spec({
    id,
    name,
    category: "challenge",
    size: { w: length, h: FIVE_LANE_WIDTH },
    length,
    lapLength: round2((length * 5) / 100),
    path: line(length),
    height: { kind: "slope", rise },
    tone: "slope",
    challenge: true,
    ...extra,
  });

/** 横坡引入段，成对使用：引入段 → 弯道 → 引出段 */
const bankEntry = (angle: number): PieceDef =>
  spec({
    id: `bank-${angle}`,
    name: `${angle}°坡道`,
    category: "challenge",
    size: { w: BANK_LENGTH, h: FIVE_LANE_WIDTH },
    length: BANK_LENGTH,
    lapLength: 2.7,
    path: line(BANK_LENGTH),
    height: flat,
    roll: { from: 0, to: angle },
    tone: "bank",
    challenge: true,
    note: "横坡引入段，长度与圈长来自规范站点的横坡段，角度档位待校准。",
  });

const bankStraight = (angle: number): PieceDef =>
  estimate({
    id: `bank-straight-${angle}`,
    name: `${angle}°直道`,
    category: "challenge",
    size: { w: 120, h: FIVE_LANE_WIDTH },
    length: 120,
    path: line(120),
    height: flat,
    roll: angle,
    tone: "bank",
    challenge: true,
    note: "带横坡的直道，尺寸待校准。",
  });

const bankCorner = (angle: number): PieceDef =>
  spec({
    id: `bank-corner-${angle}`,
    name: `${angle}°弯道`,
    category: "challenge",
    size: { w: 90, h: 90 },
    length: 94.2,
    lapLength: 4.92,
    path: arc(CORNER_RADIUS, 90),
    height: flat,
    roll: angle,
    tone: "bank",
    challenge: true,
    note: "带横坡的弯道，尺寸同 90° 弯道，角度待校准。",
  });

const changer = (id: string, name: string, length: number, shift: number, extra: Partial<PieceDef> = {}): PieceDef =>
  estimate({
    id,
    name,
    category: "challenge",
    size: { w: length, h: FIVE_LANE_WIDTH + Math.abs(shift) },
    length,
    path: sCurve(length, shift),
    height: flat,
    tone: "changer",
    challenge: true,
    note: "规范站点没有对应数据，尺寸待校准。",
    ...extra,
  });

const hump = (id: string, name: string, height: number, peaks: 1 | 2, tone: PieceDef["tone"], note: string): PieceDef =>
  estimate({
    id,
    name,
    category: "challenge",
    size: { w: 120, h: FIVE_LANE_WIDTH },
    length: 120,
    path: line(120),
    height: { kind: "hump", height, peaks },
    tone,
    challenge: true,
    note,
  });

/**
 * 马鞍 = 两节坡道背对背拼接（先上后下），是单峰；
 * 龙背 = 三个连续坡，用自定义剖面表示三峰。
 */
const threeHumps = (height: number): PieceDef["height"] => ({ kind: "profile", samples: [0, height, 0, height, 0, height, 0] });

const BANK_ANGLES = [20, 30, 45, 60] as const;

/** 昆仑四驱「赛道数据库」里起伏类零件的最高路面（毫米），用于校准估算值 */
export const HUMP_PEAKS = {
  "saddle-9": 150,
  "saddle-11": 150,
  "xl-saddle": 300,
  mountain: 450,
  "mountain-waterfall": 450,
} as const;

export const FIVE_LANE_PIECES: PieceDef[] = [
  // ---------- 直道 ----------
  straight("start", "起点 Start", 120, { quick: true, note: "全长直道加起跑线。" }),
  straight("straight-quarter", "1/4直道", 30),
  straight("straight-half", "1/2直道", 60),
  straight("straight-3q", "3/4直道", 90),
  straight("straight-full", "全长直道", 120, { quick: true }),
  estimate({
    id: "straight-100",
    name: "100mm直道",
    category: "straight",
    size: { w: 10, h: FIVE_LANE_WIDTH },
    length: 10,
    path: line(10),
    height: flat,
    tone: "base",
    note: "规范站点没有对应零件，长度按名称取 10 厘米。",
  }),

  // ---------- 弯道 ----------
  corner("corner-45", "45°弯道", CORNER_RADIUS, 45, 2.46, { w: 72, h: 72 }),
  corner("corner-90", "90°弯道", CORNER_RADIUS, 90, 4.92, { w: 90, h: 90 }, { quick: true }),
  corner("corner-digital", "数码弯道", CORNER_RADIUS, 90, 4.92, { w: 90, h: 90 }, { challenge: true }),
  corner("corner-r2100", "R2100大弯道", 180, 90, 14.33, { w: 210, h: 210 }),
  corner("hairpin-burning", "180°掉头换道", CORNER_RADIUS, 180, 9.84, { w: 90, h: 180 }, { challenge: true, tone: "changer" }),

  // ---------- 坡道 ----------
  slope("slope-full-up", "坡头", 120, SLOPE_RISE, { quick: true }),
  slope("slope-full-down", "坡尾", 120, -SLOPE_RISE),
  slope("slope-half-up", "1/2坡道（上）", 60, SLOPE_RISE),
  slope("slope-half-down", "1/2坡道（下）", 60, -SLOPE_RISE),

  // ---------- 横坡 ----------
  ...BANK_ANGLES.flatMap((angle) => [bankEntry(angle), bankStraight(angle), bankCorner(angle)]),

  // ---------- 换道 ----------
  spec({
    id: "lane-changer",
    name: "换道器",
    category: "challenge",
    size: { w: 240, h: FIVE_LANE_WIDTH + LANE_PITCH },
    length: 240,
    lapLength: 12,
    path: sCurve(240, LANE_PITCH),
    height: flat,
    tone: "changer",
    challenge: true,
  }),
  changer("overpass-changer", "立交换道器", 120, LANE_PITCH, {
    height: { kind: "hump", height: SLOPE_RISE, peaks: 1 },
  }),
  estimate({
    id: "rainbow-changer",
    name: "彩虹换道器",
    category: "challenge",
    size: { w: 120, h: 180 },
    length: 188.5,
    path: arc(CORNER_RADIUS, 180),
    height: flat,
    tone: "changer",
    challenge: true,
    special: "rainbow",
    note: "180° 掉头换道：4 条车道并排翻过一座竖立的高拱（拱顶约 600 mm，横截面为左右对称的圆润穹面），另 1 条车道贴地从拱脚下穿过；尺寸参考昆仑四驱赛道数据库，拱高为近似值。",
  }),
  changer("lightning-dragon-changer", "闪电飞龙换道器", 240, LANE_PITCH * 2),
  changer("small-ab", "小 a-b", 120, LANE_PITCH),
  changer("big-ab", "大AB", 240, LANE_PITCH * 2),

  // ---------- 起伏 ----------
  spec({
    id: "wave",
    name: "波浪道",
    category: "challenge",
    size: { w: 120, h: 72 },
    length: 120,
    lapLength: 6,
    path: line(120),
    height: { kind: "wave", amplitude: 10, cycles: 2 },
    tone: "wave",
    quick: true,
    challenge: true,
    note: "长度与圈长来自规范；起伏幅度与周期为估算。",
  }),
  estimate({
    id: "lightning",
    name: "闪电道",
    category: "challenge",
    size: { w: 120, h: FIVE_LANE_WIDTH },
    length: 120,
    path: line(120),
    height: flat,
    tone: "wave",
    challenge: true,
    note: "形状未知，暂按平直道占位，待校准。",
  }),
  estimate({
    id: "gourd",
    name: "葫芦道",
    category: "challenge",
    size: { w: 120, h: FIVE_LANE_WIDTH },
    length: 120,
    path: line(120),
    height: { kind: "wave", amplitude: 12, cycles: 1 },
    tone: "wave",
    challenge: true,
    note: "形状未知，暂按单个起伏估算，待校准。",
  }),
  hump("saddle-9", "9°马鞍", HUMP_PEAKS["saddle-9"], 1, "wave", "马鞍是两节坡道背对背拼接的单峰起伏；最高路面参考昆仑四驱赛道数据库（150 mm）。"),
  hump("saddle-11", "11°马鞍", HUMP_PEAKS["saddle-11"], 1, "wave", "马鞍是两节坡道背对背拼接的单峰起伏；最高路面参考昆仑四驱赛道数据库（150 mm）。"),
  hump("xl-saddle", "XL马鞍", HUMP_PEAKS["xl-saddle"], 1, "wave", "马鞍是两节坡道背对背拼接的单峰起伏；最高路面参考昆仑四驱赛道数据库（300 mm）。"),
  estimate({
    id: "dragonback",
    name: "龙背",
    category: "challenge",
    size: { w: 120, h: FIVE_LANE_WIDTH },
    length: 120,
    path: line(120),
    height: threeHumps(SLOPE_RISE),
    tone: "twist",
    challenge: true,
    note: "龙背由三个连续坡组成；高度按坡道高差估算，待校准。",
  }),
  hump("mountain", "大山", HUMP_PEAKS.mountain, 1, "changer", "最高路面参考昆仑四驱赛道数据库（450 mm）。"),
  hump("mountain-waterfall", "大山瀑布坡", HUMP_PEAKS["mountain-waterfall"], 1, "changer", "最高路面参考昆仑四驱赛道数据库（450 mm）。"),
  estimate({
    id: "s-slope",
    name: "S坡",
    category: "challenge",
    size: { w: 120, h: FIVE_LANE_WIDTH },
    length: 120,
    path: line(120),
    height: { kind: "slope", rise: SLOPE_RISE },
    tone: "slope",
    challenge: true,
    note: "形状未知，暂按全长坡道估算，待校准。",
  }),

  // ---------- 立体 ----------
  estimate({
    id: "stereo-wave",
    name: "立体波浪",
    category: "challenge",
    size: { w: 120, h: FIVE_LANE_WIDTH },
    length: 120,
    path: line(120),
    height: { kind: "wave", amplitude: SLOPE_RISE, cycles: 2 },
    tone: "twist",
    challenge: true,
    note: "幅度按坡道高差估算，待校准。",
  }),
  estimate({
    id: "stereo-wave-1-3",
    name: "1/3立体波浪",
    category: "challenge",
    size: { w: 120, h: FIVE_LANE_WIDTH },
    length: 120,
    path: line(120),
    height: { kind: "wave", amplitude: 25, cycles: 3 },
    tone: "twist",
    challenge: true,
    note: "幅度与周期按名称估算，待校准。",
  }),
  estimate({
    id: "twist-cw-up",
    name: "1/2顺上旋",
    category: "challenge",
    size: { w: 104, h: FIVE_LANE_WIDTH },
    length: 104,
    path: line(104),
    height: flat,
    roll: { from: 0, to: 180 },
    tone: "twist",
    challenge: true,
    note: "长度与翻滚角按名称估算，待校准。",
  }),
  estimate({
    id: "twist-cw-down",
    name: "1/2顺下旋",
    category: "challenge",
    size: { w: 104, h: FIVE_LANE_WIDTH },
    length: 104,
    path: line(104),
    height: flat,
    roll: { from: 180, to: 0 },
    tone: "twist",
    challenge: true,
    note: "长度与翻滚角按名称估算，待校准。",
  }),
  estimate({
    id: "twist-ccw-up",
    name: "1/2逆上旋",
    category: "challenge",
    size: { w: 104, h: FIVE_LANE_WIDTH },
    length: 104,
    path: line(104),
    height: flat,
    roll: { from: 0, to: -180 },
    tone: "twist",
    challenge: true,
    note: "长度与翻滚角按名称估算，待校准。",
  }),
  estimate({
    id: "twist-ccw-down",
    name: "1/2逆下旋",
    category: "challenge",
    size: { w: 104, h: FIVE_LANE_WIDTH },
    length: 104,
    path: line(104),
    height: flat,
    roll: { from: -180, to: 0 },
    tone: "twist",
    challenge: true,
    note: "长度与翻滚角按名称估算，待校准。",
  }),

  // ---------- 断崖 ----------
  estimate({
    id: "cliff-ground",
    name: "地面断崖",
    category: "challenge",
    size: { w: 120, h: FIVE_LANE_WIDTH },
    length: 120,
    path: line(120),
    height: { kind: "drop", height: 0 },
    tone: "cliff",
    challenge: true,
    note: "落差为「落到地面」，实际下降高度取决于当前高度。",
  }),
  estimate({
    id: "cliff-15",
    name: "15cm 断崖",
    category: "challenge",
    size: { w: 120, h: FIVE_LANE_WIDTH },
    length: 120,
    path: line(120),
    height: { kind: "drop", height: 150 },
    tone: "cliff",
    challenge: true,
    note: "长度待校准。",
  }),
  estimate({
    id: "cliff-30",
    name: "30cm 断崖",
    category: "challenge",
    size: { w: 120, h: FIVE_LANE_WIDTH },
    length: 120,
    path: line(120),
    height: { kind: "drop", height: 300 },
    tone: "cliff",
    challenge: true,
    note: "长度待校准。",
  }),
];
