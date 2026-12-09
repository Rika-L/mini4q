/**
 * 兼容入口：赛道适配层位于 src/jiangmen/adapter.ts，供 2D 与 Canvas 视图共用。
 * 这里保留原导入路径，避免已有调用方跟着改。
 */
export {
  buildTrackModules,
  buildVisualScene,
  TRACK_CATALOG,
} from "@/jiangmen/adapter";
