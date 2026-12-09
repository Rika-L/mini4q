import type { KLCatalogDef, KLPoint } from "./index";
import { KUNLUN_CATALOG } from "./adapter";

/**
 * 横坡模块（bank-straight-* / bank-curve-*）在昆仑数据库里存的是三维倾斜路面
 * 在水平面的投影：倾角越大，俯视足迹越被压缩、越偏离零件的标准包络。
 * 昆仑官方 plan 静态图使用的却是压缩前的标准平面足迹（「平面尺寸不压缩」）。
 *
 * 这里仅为 2D 平面图重建标准足迹：把 lanes 的 x/y 换成标准包络，
 * 但完整保留每个顶点的 z（横坡造成的真实高差），让高度色仍能按「每点真实海拔」
 * 上色——横坡外侧高、内侧低，呈现由内到外的色带，而不是误导性的纯色。
 * inlet/outlet/elevation 保持昆仑原样，端口拼接与 3D / Canvas 画法不受影响。
 * 单位沿用昆仑内部坐标：1 mm = 0.12 单位；y 轴向下，弯道朝 +y 弯。
 */

const UNITS_PER_MM = 0.12;
const ROAD_WIDTH = 590 * UNITS_PER_MM;
const HALF_WIDTH = ROAD_WIDTH / 2;
const LANE_WIDTH = ROAD_WIDTH / 5;
const CURVE_RADIUS = 605 * UNITS_PER_MM;
const STRAIGHT_LENGTH = 600 * UNITS_PER_MM;
const SAMPLE_COUNT = 96;

/** 用标准包络的 x/y 覆盖顶点，其余字段（尤其 z）从昆仑原始顶点复制 */
function reshape(source: KLPoint | undefined, x: number, y: number): KLPoint {
  return { ...(source ?? { z: 0, nx: 0, nz: 1 }), x, y };
}

/** 与 curve-90 同尺寸的 90° 圆弧；offset 相对圆心向外为正 */
function curveLanes(original: KLCatalogDef["databaseShape"]["lanes"]) {
  return Array.from({ length: 5 }, (_, lane) => {
    const trace = (offset: number, source: KLPoint[]) => {
      const radius = CURVE_RADIUS + offset;
      return Array.from({ length: SAMPLE_COUNT + 1 }, (_, index) => {
        const theta = (Math.PI / 2) * (index / SAMPLE_COUNT);
        return reshape(
          source[index],
          radius * Math.sin(theta),
          CURVE_RADIUS - radius * Math.cos(theta),
        );
      });
    };
    return {
      left: trace(HALF_WIDTH - lane * LANE_WIDTH, original[lane]!.left),
      right: trace(HALF_WIDTH - (lane + 1) * LANE_WIDTH, original[lane]!.right),
    };
  });
}

/** 600 mm 直道，车道由 y 负侧向正侧排列 */
function straightLanes(original: KLCatalogDef["databaseShape"]["lanes"]) {
  return Array.from({ length: 5 }, (_, lane) => {
    const trace = (offset: number, source: KLPoint[]) =>
      Array.from({ length: SAMPLE_COUNT + 1 }, (_, index) =>
        reshape(source[index], STRAIGHT_LENGTH * (index / SAMPLE_COUNT), offset),
      );
    return {
      left: trace(-HALF_WIDTH + lane * LANE_WIDTH, original[lane]!.left),
      right: trace(-HALF_WIDTH + (lane + 1) * LANE_WIDTH, original[lane]!.right),
    };
  });
}

const PLAN_SHAPE: Record<string, "curve" | "straight"> = {
  "bank-curve-20": "curve",
  "bank-curve-30": "curve",
  "bank-curve-45": "curve",
  "bank-curve-60": "curve",
  "bank-straight-20": "straight",
  "bank-straight-30": "straight",
  "bank-straight-45": "straight",
  "bank-straight-60": "straight",
};

/** 供 2D 平面绘制使用的目录：横坡模块换成标准足迹，其余零件完全复用昆仑定义 */
export const PLAN_CATALOG: Record<string, KLCatalogDef> = Object.fromEntries(
  Object.entries(KUNLUN_CATALOG).map(([id, def]) => {
    const shape = PLAN_SHAPE[id];
    if (!shape || !def.databaseShape) return [id, def];
    return [
      id,
      {
        ...def,
        databaseShape: {
          ...def.databaseShape,
          lanes: shape === "curve"
            ? curveLanes(def.databaseShape.lanes)
            : straightLanes(def.databaseShape.lanes),
        },
      } as KLCatalogDef,
    ];
  }),
);
