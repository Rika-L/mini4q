import raw from "./footprints.json";

/** 昆仑坐标点：[x, y, z]，单位 1 = 0.12 mm，y 轴向下 */
export type FootprintPoint = [number, number, number];

export interface PieceFootprint {
  kunlunId: string;
  kind: string;
  key: string;
  peak: number;
  delta: number;
  originZ: number;
  color?: string;
  heightPalette?: string;
  heightColor?: boolean;
  inlet: { x: number; y: number; z: number; heading: number };
  outlet: { x: number; y: number; z: number; heading: number };
  lanes: Array<{ left: FootprintPoint[]; right: FootprintPoint[] }>;
}

/**
 * 46 个零件的逐车道足迹（45 个昆仑模块 + 1 个编辑器扩展起点）。数据一次性从昆仑解包模块导出，
 * 之后作为本项目的静态资产维护，自研渲染器不再依赖解包代码。
 */
export const footprints = raw as unknown as Record<string, PieceFootprint>;

export function getFootprint(defId: string): PieceFootprint | undefined {
  // 静态 JSON 反序列化为普通对象；直接索引 "__proto__"/"constructor" 等键
  // 会取到 Object.prototype 上的继承成员，而非 undefined。
  return Object.prototype.hasOwnProperty.call(footprints, defId) ? footprints[defId] : undefined;
}
