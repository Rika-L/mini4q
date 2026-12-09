import type { KLCatalogDef, KLPoint } from "./index";
import { KUNLUN_CATALOG } from "./adapter";

/**
 * 横坡模块（bank-straight-* / bank-curve-*）在昆仑数据库里存的是三维倾斜路面
 * 在水平面的投影：倾角越大，俯视足迹越被压缩、越偏离零件的标准包络。
 * 昆仑官方 plan 静态图使用的却是压缩前的标准平面足迹（「平面尺寸不压缩」）。
 *
 * 这里仅为 2D 平面图鉴重建标准足迹：只替换 databaseShape.lanes，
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

const at = (x: number, y: number): KLPoint => ({ x, y, z: 0, nx: 0, nz: 1 });

/** 与 curve-90 同尺寸的 90° 圆弧；offset 相对圆心向外为正 */
function curveLanes() {
  return Array.from({ length: 5 }, (_, lane) => {
    const trace = (offset: number) => {
      const radius = CURVE_RADIUS + offset;
      return Array.from({ length: SAMPLE_COUNT + 1 }, (_, index) => {
        const theta = (Math.PI / 2) * (index / SAMPLE_COUNT);
        return at(radius * Math.sin(theta), CURVE_RADIUS - radius * Math.cos(theta));
      });
    };
    return {
      left: trace(HALF_WIDTH - lane * LANE_WIDTH),
      right: trace(HALF_WIDTH - (lane + 1) * LANE_WIDTH),
    };
  });
}

/** 600 mm 直道，车道由 y 负侧向正侧排列 */
function straightLanes() {
  return Array.from({ length: 5 }, (_, lane) => {
    const trace = (offset: number) =>
      Array.from({ length: SAMPLE_COUNT + 1 }, (_, index) => at(STRAIGHT_LENGTH * (index / SAMPLE_COUNT), offset));
    return {
      left: trace(-HALF_WIDTH + lane * LANE_WIDTH),
      right: trace(-HALF_WIDTH + (lane + 1) * LANE_WIDTH),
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

const CURVE_LANES = curveLanes();
const STRAIGHT_LANES = straightLanes();

/** 供 2D 平面图鉴使用的目录：横坡模块换成标准足迹，其余零件完全复用昆仑定义 */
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
          lanes: shape === "curve" ? CURVE_LANES : STRAIGHT_LANES,
        },
      } as KLCatalogDef,
    ];
  }),
);
