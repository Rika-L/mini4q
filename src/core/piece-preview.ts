import { getPieceDef } from "./catalog";
import { buildLayout, type TrackLayout } from "./geom";
import type { PieceDef, Track } from "./model/types";

/**
 * 单个零件的预览布局。
 *
 * 图鉴和详情页只需要展示一个模块，不需要编辑状态；这里用固定的 uid 和时间戳，
 * 避免服务端渲染与客户端渲染出现随机数不一致。
 */
const PREVIEW_TIME = "2026-01-01T00:00:00.000Z";
export const PREVIEW_PIECE_UID = "piece-preview";

export function buildPiecePreviewLayout(def: PieceDef, flip = false): TrackLayout {
  const track: Track = {
    version: 1,
    id: `preview-${def.id}`,
    name: `预览 · ${def.name}`,
    rails: 5,
    createdAt: PREVIEW_TIME,
    updatedAt: PREVIEW_TIME,
    pieces: [{ uid: PREVIEW_PIECE_UID, defId: def.id, turn: 0, flip }],
  };
  return buildLayout(track, (id) => (id === def.id ? def : getPieceDef(id)));
}
