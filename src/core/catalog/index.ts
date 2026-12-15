import type { HeightSpec, PathSpec, PieceDef, RailCount, RollSpec } from "../model/types";
import { FIVE_LANE_PIECES } from "./five-lane";

/** 三轨零件目录尚未录入，留待后续版本 */
const THREE_LANE_PIECES: PieceDef[] = [];

const CATALOGS: Record<RailCount, PieceDef[]> = {
  3: THREE_LANE_PIECES,
  5: FIVE_LANE_PIECES,
};

export type Catalog = ReturnType<typeof getCatalog>;

function getCatalogForRails(rails: RailCount): PieceDef[] | undefined {
  if (!Object.prototype.hasOwnProperty.call(CATALOGS, rails)) return undefined;
  return CATALOGS[rails];
}

function clonePath(path: PathSpec): PathSpec {
  switch (path.kind) {
    case "line":
      return { kind: "line", length: path.length };
    case "arc":
      return { kind: "arc", radius: path.radius, angle: path.angle };
    case "s":
      return { kind: "s", length: path.length, shift: path.shift };
    case "bezier":
      return { kind: "bezier", out: { ...path.out }, turn: path.turn };
  }
}

function cloneHeight(height: HeightSpec): HeightSpec {
  switch (height.kind) {
    case "flat":
      return { kind: "flat" };
    case "slope":
      return { kind: "slope", rise: height.rise };
    case "hump":
      return { kind: "hump", height: height.height, peaks: height.peaks };
    case "wave":
      return { kind: "wave", amplitude: height.amplitude, cycles: height.cycles };
    case "drop":
      return { kind: "drop", height: height.height };
    case "profile":
      return { kind: "profile", samples: [...height.samples] };
  }
}

function cloneRoll(roll: RollSpec | undefined): RollSpec | undefined {
  if (typeof roll === "object" && roll !== null) return { from: roll.from, to: roll.to };
  return roll;
}

/** 零件定义含尺寸、路径、高度等嵌套对象，必须逐层复制，避免调用方改副本污染全局目录。 */
function clonePieceDef(def: PieceDef): PieceDef {
  return {
    ...def,
    size: { ...def.size },
    path: clonePath(def.path),
    height: cloneHeight(def.height),
    roll: cloneRoll(def.roll),
  };
}

/** 取某个轨数的零件目录（返回深拷贝，防止被意外修改） */
export function getCatalog(rails: RailCount): PieceDef[] {
  const defs = getCatalogForRails(rails);
  return defs ? defs.map(clonePieceDef) : [];
}

const DEFS_BY_ID = new Map(CATALOGS[5].map((def) => [def.id, def]));
const QUICK_BY_RAILS = new Map<RailCount, PieceDef[]>();

/** 按 defId 查找模块定义 */
export function getPieceDef(id: string): PieceDef | undefined {
  return DEFS_BY_ID.get(id);
}

/** 快捷栏模块 */
export function getQuickPieces(rails: RailCount): PieceDef[] {
  let cached = QUICK_BY_RAILS.get(rails);
  if (!cached) {
    const defs = getCatalogForRails(rails);
    if (!defs) return [];
    cached = defs.filter((def) => def.quick);
    QUICK_BY_RAILS.set(rails, cached);
  }
  return cached.map(clonePieceDef);
}

export function isKnownPiece(id: string): boolean {
  return DEFS_BY_ID.has(id);
}

/** 起点类模块：可作为赛道首件，并带起跑线与五车道语义色 */
const START_DEF_IDS = new Set(["start", "start-120"]);

export function isStartPiece(id: string): boolean {
  return START_DEF_IDS.has(id);
}
