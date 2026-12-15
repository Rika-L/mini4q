import type { PieceDef, RailCount } from "../model/types";
import { FIVE_LANE_PIECES } from "./five-lane";

/** 三轨零件目录尚未录入，留待后续版本 */
const THREE_LANE_PIECES: PieceDef[] = [];

const CATALOGS: Record<RailCount, PieceDef[]> = {
  3: THREE_LANE_PIECES,
  5: FIVE_LANE_PIECES,
};

export type Catalog = ReturnType<typeof getCatalog>;

/** 取某个轨数的零件目录（返回副本，防止被意外修改） */
export function getCatalog(rails: RailCount): PieceDef[] {
  return [...CATALOGS[rails]];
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
    cached = CATALOGS[rails].filter((def) => def.quick);
    QUICK_BY_RAILS.set(rails, cached);
  }
  return [...cached];
}

export function isKnownPiece(id: string): boolean {
  return DEFS_BY_ID.has(id);
}

/** 起点类模块：可作为赛道首件，并带起跑线与五车道语义色 */
const START_DEF_IDS = new Set(["start", "start-120"]);

export function isStartPiece(id: string): boolean {
  return START_DEF_IDS.has(id);
}
