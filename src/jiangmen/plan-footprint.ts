import type { KLCatalogDef, KLPoint } from "./types";
import { TRACK_CATALOG } from "./adapter";
import { angleFamilyFromCatalogId } from "./runtime";

/**
 * 横坡模块（bank-straight-* / bank-curve-*）在昆仑数据库里存的是三维倾斜路面
 * 在水平面的投影：倾角越大，俯视足迹越被压缩、越偏离零件的标准包络。
 * 昆仑官方 plan 静态图使用的却是压缩前的标准平面足迹（「平面尺寸不压缩」）。
 *
 * 这里仅为 2D 平面图重建标准足迹：把 lanes 的 x/y 换成标准包络。高度不沿用
 * 数据库的横向车道高差，而是复刻昆仑 3D 场景 `bankedCurveVisuals` 的 visualBank：
 * 先把横坡件还原成标准平面件，再绕入口整体倾斜，`z = along * sin(bank)`。
 * `along` 是相对入口沿行进方向的投影，与横向车道无关，因此同一条倾斜线上
 * 内外侧高度一致，颜色表现为一个整体平面由低到高，而不是内外侧色带。
 * inlet/outlet/elevation 保持昆仑原样，端口拼接与 3D / Canvas 画法不受影响。
 * 单位沿用昆仑内部坐标：1 mm = 0.12 单位；y 轴向下，弯道朝 +y 弯。
 */

const UNITS_PER_MM = 0.12;
const ROAD_WIDTH = 590 * UNITS_PER_MM;
const HALF_WIDTH = ROAD_WIDTH / 2;
const LANE_WIDTH = ROAD_WIDTH / 5;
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

/**
 * 横坡弯道的 2D 平面足迹：沿真实端口位移走一条 90° 贝塞尔，车道按法线偏移。
 *
 * 昆仑给每块横坡弯道不同的端口位移（20°≈597mm、60°≈315mm），几何内核用
 * `pathFromKunlun` 的贝塞尔按这些位移摆放模块。旧版 2D 足迹一律画 605mm 的
 * 标准圆弧，路面终点与真实端口最多差 30cm（60°），看起来就是「接不上」。
 * 这里用与内核一致的控制点公式重建车道：入口仍为 (0,0)、路宽保持标准
 * 590mm，出口中心线精确落在 outlet，使绘制与实际连接一致。
 */
function curveLanes(
  original: KLCatalogDef["databaseShape"]["lanes"],
  bankSin: number,
  outlet: { x: number; y: number },
) {
  const chord = Math.hypot(outlet.x, outlet.y);
  const radians = Math.PI / 2;
  const radius = chord / (2 * Math.sin(radians / 2));
  const handle = (4 / 3) * Math.tan(radians / 4) * radius;
  const p1 = { x: handle, y: 0 };
  const p2 = { x: outlet.x - handle * Math.cos(radians), y: outlet.y - handle * Math.sin(radians) };
  const at = (t: number) => {
    const u = 1 - t;
    const x = 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t * t * t * outlet.x;
    const y = 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t * t * t * outlet.y;
    const dx = 3 * u * u * p1.x + 6 * u * t * (p2.x - p1.x) + 3 * t * t * (outlet.x - p2.x);
    const dy = 3 * u * u * p1.y + 6 * u * t * (p2.y - p1.y) + 3 * t * t * (outlet.y - p2.y);
    const length = Math.hypot(dx, dy) || 1;
    return { x, y, nx: dy / length, ny: -dx / length };
  };
  return Array.from({ length: 5 }, (_, lane) => {
    const trace = (offset: number, source: KLPoint[]) =>
      Array.from({ length: SAMPLE_COUNT + 1 }, (_, index) => {
        const p = at(index / SAMPLE_COUNT);
        // 法线指向弯道外侧：入口处为 -y，出口处为 +x，与旧圆弧一致
        return reshape(source[index], p.x + offset * p.nx, p.y + offset * p.ny, bankSin);
      });
    return {
      left: trace(HALF_WIDTH - lane * LANE_WIDTH, original[lane]!.left),
      right: trace(HALF_WIDTH - (lane + 1) * LANE_WIDTH, original[lane]!.right),
    };
  });
}

/** 600 mm 直道，车道由 y 负侧向正侧排列 */
function straightLanes(original: KLCatalogDef["databaseShape"]["lanes"], bankSin: number) {
  return Array.from({ length: 5 }, (_, lane) => {
    const trace = (offset: number, source: KLPoint[]) =>
      Array.from({ length: SAMPLE_COUNT + 1 }, (_, index) =>
        reshape(source[index], STRAIGHT_LENGTH * (index / SAMPLE_COUNT), offset, bankSin),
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
            ? curveLanes(def.databaseShape.lanes, bankSin, def.outlet)
            : straightLanes(def.databaseShape.lanes, bankSin),
        },
      } as KLCatalogDef,
    ];
  }),
);
