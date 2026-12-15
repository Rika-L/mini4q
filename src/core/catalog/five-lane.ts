import type { HeightSpec, PathSpec, PieceCategory, PieceDef, PieceTone, RollSpec } from "../model/types";
import { KUNLUN_PIECES, kunlunMatch } from "./kunlun-map";
import { MUSASABI, musasabiElevationSamples } from "./musasabi-spec";

/**
 * 五轨零件目录，严格以昆仑四驱「赛道数据库正式版 V2」为尺寸基准。
 *
 * - `lenMm` / `widMm`：占地尺寸，毫米 → 厘米
 * - `out`：端口位移与转角，毫米 / 度 → 厘米 / 度
 * - `trackMm`：五条车道的总长度，÷5 得中心线长度，÷1000 得圈长（米）
 * - `elev`：97 点中心线高度剖面，毫米；昆仑没有给出剖面时按 `peak` 做单峰近似
 *
 * 名称、尺寸、路径端口与高度均来自昆仑数据；仅横坡角度、分类、配色和快捷栏位置
 * 属于编辑器展示元数据，不影响几何。旧的 Lane5 / 三轨估算尺寸不再参与建模。
 */

const round2 = (value: number) => Math.round(value * 100) / 100;

/** 昆仑数据里重复的 label 只算一次：模块库构建每个 def 时都要判断横坡弯是否同名冲突。 */
const labelCounts = new Map<string, number>();
const kunlunPieces = Object.values(KUNLUN_PIECES);
for (let specIndex = 0; specIndex < kunlunPieces.length; specIndex++) {
  const spec = kunlunPieces[specIndex]!;
  labelCounts.set(spec.label, (labelCounts.get(spec.label) ?? 0) + 1);
}

export const FIVE_LANE_WIDTH = round2(KUNLUN_PIECES["start"]!.widMm / 10);
export const LANE_PITCH = round2(FIVE_LANE_WIDTH / 5);
export const SLOPE_RISE = KUNLUN_PIECES["local-half-spin"]!.delta;
export const BANK_LENGTH = round2(KUNLUN_PIECES["ramp-half"]!.out[0] / 10);

export const HUMP_PEAKS = {
  "saddle-9": KUNLUN_PIECES["local-nine-degree"]!.peak,
  "saddle-11": KUNLUN_PIECES["saddle-11"]!.peak,
  "xl-saddle": KUNLUN_PIECES["xl-saddle"]!.peak,
  mountain: KUNLUN_PIECES["mountain"]!.peak,
  "mountain-waterfall": KUNLUN_PIECES["waterfall"]!.peak,
} as const;

interface PieceMeta {
  category: PieceCategory;
  tone: PieceTone;
  quick?: boolean;
  challenge?: boolean;
  special?: PieceDef["special"];
  roll?: RollSpec;
  /** 昆仑没有给出 elev 剖面时，落差类模块用固定下降高度 */
  drop?: number;
}

const META: Record<string, PieceMeta> = {
  start: { category: "straight", tone: "base", quick: true },
  "start-120": { category: "straight", tone: "base", quick: true },
  "straight-quarter": { category: "straight", tone: "base" },
  "straight-half": { category: "straight", tone: "base" },
  "straight-full": { category: "straight", tone: "base", quick: true },
  "straight-100": { category: "straight", tone: "base" },

  "corner-45": { category: "corner", tone: "base" },
  "corner-90": { category: "corner", tone: "base", quick: true },
  "corner-digital": { category: "corner", tone: "base", challenge: true },

  "bank-20": { category: "challenge", tone: "bank", challenge: true, roll: { from: 0, to: 20 } },
  "bank-30": { category: "challenge", tone: "bank", challenge: true, quick: true, roll: { from: 0, to: 30 } },
  "bank-45": { category: "challenge", tone: "bank", challenge: true, roll: { from: 0, to: 45 } },
  "bank-60": { category: "challenge", tone: "bank", challenge: true, roll: { from: 0, to: 60 } },
  "bank-straight-20": { category: "challenge", tone: "bank", challenge: true, roll: 20 },
  "bank-straight-30": { category: "challenge", tone: "bank", challenge: true, roll: 30 },
  "bank-straight-45": { category: "challenge", tone: "bank", challenge: true, roll: 45 },
  "bank-straight-60": { category: "challenge", tone: "bank", challenge: true, roll: 60 },
  "bank-corner-20": { category: "challenge", tone: "bank", challenge: true, roll: 20 },
  "bank-corner-30": { category: "challenge", tone: "bank", challenge: true, roll: 30 },
  "bank-corner-45": { category: "challenge", tone: "bank", challenge: true, roll: 45 },
  "bank-corner-60": { category: "challenge", tone: "bank", challenge: true, roll: 60 },

  "overpass-changer": { category: "challenge", tone: "changer", challenge: true },
  "rainbow-changer": { category: "challenge", tone: "changer", challenge: true, special: "rainbow" },
  "musasabi-changer": { category: "challenge", tone: "changer", challenge: true, special: "musasabi" },
  "lightning-dragon-changer": { category: "challenge", tone: "changer", challenge: true },
  "small-ab": { category: "challenge", tone: "changer", challenge: true },
  "big-ab": { category: "challenge", tone: "changer", challenge: true },

  wave: { category: "challenge", tone: "wave", challenge: true, quick: true },
  lightning: { category: "challenge", tone: "wave", challenge: true },
  gourd: { category: "challenge", tone: "wave", challenge: true },
  mantou: { category: "challenge", tone: "wave", challenge: true },
  "saddle-9": { category: "challenge", tone: "wave", challenge: true },
  "saddle-11": { category: "challenge", tone: "wave", challenge: true },
  "xl-saddle": { category: "challenge", tone: "wave", challenge: true },
  dragonback: { category: "challenge", tone: "twist", challenge: true },
  mountain: { category: "challenge", tone: "changer", challenge: true },
  "mountain-waterfall": { category: "challenge", tone: "changer", challenge: true },
  "s-slope": { category: "challenge", tone: "slope", challenge: true },
  "stereo-wave": { category: "challenge", tone: "twist", challenge: true },
  "stereo-wave-1-3": { category: "challenge", tone: "twist", challenge: true },

  "twist-cw-up": { category: "challenge", tone: "twist", challenge: true, roll: { from: 0, to: 180 } },
  "twist-cw-down": { category: "challenge", tone: "twist", challenge: true, roll: { from: 180, to: 0 } },
  "twist-ccw-up": { category: "challenge", tone: "twist", challenge: true, roll: { from: 0, to: -180 } },
  "twist-ccw-down": { category: "challenge", tone: "twist", challenge: true, roll: { from: -180, to: 0 } },

  "cliff-ground": { category: "challenge", tone: "cliff", challenge: true, drop: 0 },
  "cliff-15": { category: "challenge", tone: "cliff", challenge: true, drop: 150 },
  "cliff-30": { category: "challenge", tone: "cliff", challenge: true, drop: 300 },
};

/** 昆仑给出 elev 剖面时逐点采用；未给出时按峰值做单峰近似，断崖按固定落差处理 */
function heightFromKunlun(defId: string, peak: number, delta: number, elev: number[], drop?: number): HeightSpec {
  if (drop !== undefined) return { kind: "drop", height: drop };
  if (defId === "rainbow-changer") return { kind: "flat" };
  if (elev.some((value) => Math.abs(value) > 1e-6)) return { kind: "profile", samples: [...elev] };
  if (Math.abs(delta) > 1e-6 && elev.length === 0) return { kind: "slope", rise: delta };
  if (peak > 0) return { kind: "hump", height: peak, peaks: 1 };
  return { kind: "flat" };
}

/**
 * 用昆仑 `out` 构造平面路径。
 * 标准圆弧保留 arc，便于自动转向；不规则横坡弯道与旋转类模块用贝塞尔精确落在端口上。
 */
function pathFromKunlun(defId: string, kind: string, out: [number, number, number]): PathSpec {
  const x = round2(out[0] / 10);
  const y = round2(out[1] / 10);
  const turn = out[2];

  if (defId === "rainbow-changer") return { kind: "arc", radius: round2(Math.abs(y) / 2), angle: 180 };
  if (turn === 0 && Math.abs(y) < 1e-6) return { kind: "line", length: Math.abs(x) };
  if (kind === "arc" && turn > 0) {
    const radius = round2(y / (1 - Math.cos((turn * Math.PI) / 180)));
    return { kind: "arc", radius, angle: turn };
  }
  return { kind: "bezier", out: { x, y }, turn };
}

/**
 * 飞鼠换道器：日本杯五轨自制赛段，不在昆仑零售零件数据库里。
 * 长度按 3 个标准直道块（每块 120 cm，共 360 cm）；高度剖面由自定义几何按官方俯视图提供。
 * 逐车道几何由江门场景内核的自定义零件定义提供，这里只描述路径/高度元数据。
 */
function buildMusasabiChanger(meta: PieceMeta): PieceDef {
  const lengthCm = MUSASABI.lengthMm / 10;
  const lapLength = round2((lengthCm * 5) / 100);
  return {
    id: "musasabi-changer",
    name: "飞鼠换道器",
    category: meta.category,
    size: { w: lengthCm, h: FIVE_LANE_WIDTH },
    length: lengthCm,
    lapLength,
    source: "estimate",
    path: { kind: "line", length: lengthCm },
    height: { kind: "profile", samples: musasabiElevationSamples(round2) },
    tone: meta.tone,
    challenge: meta.challenge,
    special: meta.special,
    note:
      "日本杯五轨自制赛段，非田宫零售零件；长度等于 3 个标准直道块（360 cm）。按田宫官方俯视图逐像素还原：两段坡道同向斜跨、中间错位断开，起跳段末端腾空飞越落到上方车道完成换道。高度剖面双端起伏（起跳升、落地降），坡道低矮且不使用可见支撑，逐车道几何由自定义场景内核生成。",
  };
}

function buildPiece(defId: string, meta: PieceMeta): PieceDef {
  if (defId === "musasabi-changer") return buildMusasabiChanger(meta);
  const match = kunlunMatch(defId);
  if (!match) throw new Error(`零件 ${defId} 没有昆仑对应关系`);
  const spec = KUNLUN_PIECES[match.id];
  if (!spec) throw new Error(`昆仑零件 ${match.id} 不存在`);

  const hasProfile = spec.elev.some((value) => Math.abs(value) > 1e-6);
  const height = heightFromKunlun(defId, spec.peak, spec.delta, spec.elev, meta.drop);
  const approximateHeight = spec.kind !== "cliff" && height.kind === "hump" && !hasProfile;
  const note = [
    spec.db.startsWith("EXT-")
      ? `编辑器扩展零件（起点 Start 延长至 ${round2(spec.lenMm / 10)} cm）`
      : `昆仑四驱赛道数据库 ${spec.db}（${spec.label}）`,
    `端口 ${spec.out.map((value) => round2(value)).join(" / ")} mm`,
    `五车道总长 ${spec.trackMm} mm`,
    approximateHeight ? "昆仑仅给出峰值，剖面按单峰近似" : undefined,
  ]
    .filter(Boolean)
    .join("；");

  return {
    id: defId,
    // 昆仑数据里部分普通弯道与横坡弯道同名（都叫「N°弯道」），模块库无法区分；
    // 仅当该 label 在昆仑数据中重复时，才给横坡版加标识。几何与源数据不变。
    name: meta.roll && defId.startsWith("bank-corner") && (labelCounts.get(spec.label) ?? 0) > 1
      ? spec.label.replace("弯道", "横坡弯")
      : spec.label,
    category: meta.category,
    size: { w: round2(spec.lenMm / 10), h: round2(spec.widMm / 10) },
    length: round2(spec.trackMm / 50),
    lapLength: round2(spec.trackMm / 1000),
    source: "spec",
    path: pathFromKunlun(defId, spec.kind, spec.out),
    height,
    roll: meta.roll,
    tone: meta.tone,
    quick: meta.quick,
    challenge: meta.challenge,
    special: meta.special,
    note,
    kunlunId: match.id,
  };
}

/** 45 个昆仑五轨模块 + 1 个编辑器扩展起点，尺寸与几何由规格数据生成 */
export const FIVE_LANE_PIECES: PieceDef[] = Object.entries(META).map(([defId, meta]) => buildPiece(defId, meta));
