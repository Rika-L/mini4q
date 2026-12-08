/**
 * 兼容入口：昆仑赛道适配层已上移到 src/kunlun/adapter.ts，供 2D 与 Canvas 视图共用。
 * 这里保留原导入路径，避免 3D Canvas 相关调用方跟着改。
 */
export { buildKunlunModules, buildKunlunVisual, KUNLUN_CATALOG } from "@/kunlun/adapter";
