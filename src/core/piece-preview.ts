import { getPieceDef } from "./catalog";
import { buildLayout, type Sample, type TrackLayout } from "./geom";
import type { PieceDef, Track } from "./model/types";

/**
 * 单个零件的预览布局。
 *
 * 图鉴和详情页只需要展示一个模块，不需要编辑状态；这里用固定的 uid 和时间戳，
 * 避免服务端渲染与客户端渲染出现随机数不一致。
 */
const PREVIEW_TIME = "2026-01-01T00:00:00.000Z";
export const PREVIEW_PIECE_UID = "piece-preview";

function shiftZ<T extends { z: number }>(samples: T[], lift: number): T[] {
  const result: T[] = new Array(samples.length);
  for (let index = 0; index < samples.length; index++) {
    const sample = samples[index]!;
    result[index] = { ...sample, z: sample.z + lift };
  }
  return result;
}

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
  const layout = buildLayout(track, (id) => (id === def.id ? def : getPieceDef(id)));

  // 反接坡道的高度剖面沿行进方向倒放，入口 0 → 出口负值，单独预览时会沉到地台下。
  // 预览是纯展示：整体抬升让最低点落在地面 0，不改变赛道数据。
  let minZ = 0;
  for (let pieceIndex = 0; pieceIndex < layout.pieces.length; pieceIndex++) {
    const piece = layout.pieces[pieceIndex]!;
    const centerline = piece.samples.centerline;
    for (let index = 0; index < centerline.length; index++) {
      const z = centerline[index]!.z;
      if (z < minZ) minZ = z;
    }
  }
  if (minZ < 0) {
    const lift = -minZ;
    for (let pieceIndex = 0; pieceIndex < layout.pieces.length; pieceIndex++) {
      const piece = layout.pieces[pieceIndex]!;
      piece.entry = { ...piece.entry, z: piece.entry.z + lift };
      piece.exit = { ...piece.exit, z: piece.exit.z + lift };
      piece.samples = {
        ...piece.samples,
        entry: piece.entry,
        exit: piece.exit,
        centerline: shiftZ(piece.samples.centerline, lift),
        left: shiftZ(piece.samples.left, lift),
        right: shiftZ(piece.samples.right, lift),
        surfaces: piece.samples.surfaces?.map((surface) => ({
          ...surface,
          centerline: shiftZ(surface.centerline, lift),
          left: shiftZ(surface.left, lift),
          right: shiftZ(surface.right, lift),
          outline: shiftZ(surface.outline as Sample[], lift),
        })),
      };
    }
  }
  return layout;
}
