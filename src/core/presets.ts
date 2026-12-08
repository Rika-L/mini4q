import { createPiece, createTrack } from "./model/factory";
import type { Track } from "./model/types";

/** 内置赛道：打开编辑器时的示例，也是后续「预设赛道」的雏形 */

export interface TrackPreset {
  id: string;
  name: string;
  description: string;
  build: () => Track;
}

/** 示例矩形赛道：起点 + 一条全长直道 + 3 组「90° 弯道 + 两条全长直道」+ 最后一个 90° 弯道 */
function buildRectangle(): Track {
  const ids: string[] = ["start", "straight-full"];
  for (let i = 0; i < 3; i++) ids.push("corner-90", "straight-full", "straight-full");
  ids.push("corner-90");
  const track = createTrack({ name: "示例矩形赛道" });
  return { ...track, pieces: ids.map((id) => createPiece(id)) };
}

export const TRACK_PRESETS: TrackPreset[] = [
  {
    id: "rectangle",
    name: "示例矩形赛道",
    description: "由 7 条全长直道和 4 个 90° 弯道围成的闭合矩形，占地 4.2 m × 4.2 m。",
    build: buildRectangle,
  },
];

/** 打开编辑器时默认载入的赛道 */
export function defaultTrack(): Track {
  return TRACK_PRESETS[0].build();
}
