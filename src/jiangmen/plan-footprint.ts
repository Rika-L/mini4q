import type { KLCatalogDef, KLPoint } from "./types";
import { TRACK_CATALOG } from "./adapter";
import { angleFamilyFromCatalogId } from "./runtime";

/**
 * 横坡模块（bank-straight-* / bank-curve-*）在数据库里存的是三维倾斜路面
 * 在水平面的投影：倾角越大，俯视足迹越被压缩、越偏离零件的标准包络。
 * 官方 plan 静态图使用的却是压缩前的标准平面足迹（「平面尺寸不压缩」）。
 *
 * 这里仅为 2D 平面图重建标准足迹：把 lanes 的 x/y 换成标准包络。高度不沿用
 * 数据库的横向车道高差，而是复刻 3D 场景 `bankedCurveVisuals` 的 visualBank：
 * 先把横坡件还原成标准平面件，再绕入口整体倾斜，`z = along * sin(bank)`。
 * `along` 是相对入口沿行进方向的投影，与横向车道无关，因此同一条倾斜线上
 * 内外侧高度一致，颜色表现为一个整体平面由低到高，而不是内外侧色带。
 * inlet/outlet/elevation 保持原样，端口拼接与 3D / Canvas 画法不受影响。
 * 单位沿用内部坐标：1 mm = 0.12 单位；y 轴向下，弯道朝 +y 弯。
 */

const UNITS_PER_MM = 0.12;
const ROAD_WIDTH = 590 * UNITS_PER_MM;
const HALF_WIDTH = ROAD_WIDTH / 2;
const LANE_WIDTH = ROAD_WIDTH / 5;
// 弯道标准平面足迹半径：R60（600 mm）。端口与直道 120cm 整除，闭环不积累误差。
const CURVE_RADIUS = 600 * UNITS_PER_MM;
const STRAIGHT_LENGTH = 600 * UNITS_PER_MM;
const SAMPLE_COUNT = 96;

/**
 * 用标准包络的 x/y 覆盖顶点，并按 visualBank 计算局部高度。
 * 标准件的入口在局部原点、行进方向为 +x，所以 along 就是 x；
 * 镜像只翻 y，旋转只改变后续世界变换，均不影响这里的局部 z。
 */
function reshape(source: KLPoint | undefined, x: number, y: number, bankSin: number): KLPoint {
  return { ...(source ?? { nx: 0, nz: 1 }), x, y, z: x * bankSin };
}

/** 与 curve-90 同尺寸的 90° 圆弧；offset 相对圆心向外为正 */
function curveLanes(original: KLCatalogDef["databaseShape"]["lanes"], bankSin: number) {
  const lanes = new Array<{ left: KLPoint[]; right: KLPoint[] }>(5);
  for (let lane = 0; lane < 5; lane++) {
    const trace = (offset: number, source: KLPoint[]) => {
      const radius = CURVE_RADIUS + offset;
      const points = new Array<KLPoint>(SAMPLE_COUNT + 1);
      for (let index = 0; index <= SAMPLE_COUNT; index++) {
        const theta = (Math.PI / 2) * (index / SAMPLE_COUNT);
        points[index] = reshape(
          source[index],
          radius * Math.sin(theta),
          CURVE_RADIUS - radius * Math.cos(theta),
          bankSin,
        );
      }
      return points;
    };
    lanes[lane] = {
      left: trace(HALF_WIDTH - lane * LANE_WIDTH, original[lane]!.left),
      right: trace(HALF_WIDTH - (lane + 1) * LANE_WIDTH, original[lane]!.right),
    };
  }
  return lanes;
}

/** 600 mm 直道，车道由 y 负侧向正侧排列 */
function straightLanes(original: KLCatalogDef["databaseShape"]["lanes"], bankSin: number) {
  const lanes = new Array<{ left: KLPoint[]; right: KLPoint[] }>(5);
  for (let lane = 0; lane < 5; lane++) {
    const trace = (offset: number, source: KLPoint[]) => {
      const points = new Array<KLPoint>(SAMPLE_COUNT + 1);
      for (let index = 0; index <= SAMPLE_COUNT; index++) {
        points[index] = reshape(source[index], STRAIGHT_LENGTH * (index / SAMPLE_COUNT), offset, bankSin);
      }
      return points;
    };
    lanes[lane] = {
      left: trace(-HALF_WIDTH + lane * LANE_WIDTH, original[lane]!.left),
      right: trace(-HALF_WIDTH + (lane + 1) * LANE_WIDTH, original[lane]!.right),
    };
  }
  return lanes;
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

/** 供 2D 平面绘制使用的目录：横坡模块换成标准足迹，其余零件完全复用赛道数据库定义 */
export const PLAN_CATALOG: Record<string, KLCatalogDef> = Object.fromEntries(
  Object.entries(TRACK_CATALOG).map(([id, def]) => {
    const shape = PLAN_SHAPE[id];
    const angle = angleFamilyFromCatalogId(id);
    if (!shape || !angle || !def.databaseShape) return [id, def];
    const bankSin = Math.sin((angle * Math.PI) / 180);
    return [
      id,
      {
        ...def,
        databaseShape: {
          ...def.databaseShape,
          lanes: shape === "curve"
            ? curveLanes(def.databaseShape.lanes, bankSin)
            : straightLanes(def.databaseShape.lanes, bankSin),
        },
      } as KLCatalogDef,
    ];
  }),
);
