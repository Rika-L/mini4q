import { createTrack } from "./model/factory";
import type { Track } from "./model/types";

/**
 * 打开编辑器时使用的赛道：只有起点的空赛道。
 * 预设赛道留到后续步骤再做，届时在这里补充列表即可。
 */
export function defaultTrack(): Track {
  return createTrack();
}
