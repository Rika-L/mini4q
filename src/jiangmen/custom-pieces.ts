import type { KLCatalogDef, KLPoint, KLSurfaceShape } from "./types";
import { MUSASABI, MUSASABI_EDGES, MUSASABI_LAUNCH_PX } from "../core/catalog/musasabi-spec";

/**
 * 程序化生成的自定义零件定义。
 *
 * 这些零件不是昆仑赛道数据库里的零售模块，而是日本杯自制赛段（例如飞鼠换道器）。
 * 这里按公开的尺寸/结构描述构造与 `KLCatalogDef` 兼容的数据，让 2D 与 3D 渲染内核
 * 都能像绘制普通数据库零件一样绘制它们，无需在渲染层写一次性特判。
 */

/** 江门内核单位：1 mm = 0.12 单位，1 cm = 1.2 单位 */
const UNITS_PER_MM = 0.12;
const ROAD_WIDTH_MM = MUSASABI.roadWidthMm;
const LANE_WIDTH_MM = ROAD_WIDTH_MM / 5;
const HALF_WIDTH = (ROAD_WIDTH_MM * UNITS_PER_MM) / 2;
const LANE_WIDTH = LANE_WIDTH_MM * UNITS_PER_MM;
const SAMPLES = 96;

const point = (x: number, y: number, z = 0): KLPoint => ({ x, y, z, nx: 0, nz: 1 });

/**
 * 飞鼠换道器（Musasabi Changer）。
 *
 * 田宫日本杯五轨自制赛段。当前定版几何：
 * - 右半落地段为唯一形状源，逐像素扫描自田宫官方 2020 俯视图；左半起跳段由它经
 *   中心对称镜像推出（x'=1014-x, y'=749-y），两坡唇严格正对、中间错位断口；
 * - 赛车从起跳段高端腾空飞越，落到上方车道的落地坡完成换道；
 * - 高度剖面双端起伏：起跳段抬升到坡顶、断口腾空、落地段降回地面；
 * - 两段坡道都不使用可见支撑（悬空造型）。
 * 长度取 3 个标准直道块（1 块 = 120 cm，共 360 cm）；坡高 100 mm 为用户锁定值。
 */
function buildMusasabiChanger(): KLCatalogDef {
  const lengthMm = MUSASABI.lengthMm;
  const span = lengthMm * UNITS_PER_MM;
  // 坡顶只比地面高约 2 个护墙高（护墙 50 mm），保持低坡造型。
  const peakMm = MUSASABI.peakMm;

  const linear = (value: number) => Math.min(1, Math.max(0, value));

  // ===== 官方 2020 俯视图多边形矢量化 =====
  // 整段 360cm = 3 标准块 = 官方图 x_img 0..1014；赛道 y_img 292..457。
  // 顶点来自 10 倍放大 + 逐列像素扫描，端面为斜切（不是矩形 band）。
  const IMG_SPAN = MUSASABI.imageSpan;
  const IMG_TOP = MUSASABI.imageTop;
  const IMG_BOTTOM = MUSASABI.imageBottom;
  const toT = (px: number) => px / IMG_SPAN;
  const toY = (py: number) => -HALF_WIDTH + ((py - IMG_TOP) / (IMG_BOTTOM - IMG_TOP)) * 2 * HALF_WIDTH;
  type EdgePoint = [number, number]; // [x_img, y_img]
  const edgeY = (edge: EdgePoint[], px: number): number => {
    if (px <= edge[0]![0]) return edge[0]![1];
    for (let i = 1; i < edge.length; i++) {
      const a = edge[i - 1]!, b = edge[i]!;
      if (px <= b[0]) return a[1] + ((px - a[0]) / (b[0] - a[0])) * (b[1] - a[1]);
    }
    return edge.at(-1)![1];
  };
  // 用上下两条折线（官方像素逐列扫描拟合）栅格化为 left/right 点列，z 沿 px 线性起伏。
  const polyBand = (
    topEdge: EdgePoint[], bottomEdge: EdgePoint[],
    pxStart: number, pxEnd: number, fromZ: number, toZ: number,
  ): { left: KLPoint[]; right: KLPoint[] } => {
    const left: KLPoint[] = [];
    const right: KLPoint[] = [];
    // 采样必须包含精确的 pxStart / pxEnd：只取 96 点固定网格会让起跳唇口和落地唇口
    // 吸附到相邻网格点（起跳 154/464、落地 550），让最关键的断口两端偏离规格顶点数厘米。
    const samples = [pxStart, pxEnd];
    for (let index = 0; index <= SAMPLES; index++) {
      const px = (index / SAMPLES) * IMG_SPAN;
      if (px > pxStart && px < pxEnd) samples.push(px);
    }
    samples.sort((a, b) => a - b);
    for (const px of samples) {
      const t = px / IMG_SPAN;
      const u = linear((px - pxStart) / (pxEnd - pxStart));
      const z = (fromZ + (toZ - fromZ) * u) * UNITS_PER_MM;
      const x = span * t;
      left.push(point(x, toY(edgeY(topEdge, px)), z));
      right.push(point(x, toY(edgeY(bottomEdge, px)), z));
    }
    return { left, right };
  };
  // 起跳段：官方左半短楔形，下缘从赛道下缘连续长出，顶点以
  // MUSASABI_EDGES.launchTop/launchBottom 为准，区间 140..425。
  const launchTop: EdgePoint[] = MUSASABI_EDGES.launchTop.map(([x, y]) => [x, y]);
  const launchBottom: EdgePoint[] = MUSASABI_EDGES.launchBottom.map(([x, y]) => [x, y]);
  // 落地段：上边扫描 (550,323)→(700,298)→(725,296) 升到最高，随后快速下降；
  // 下边 (550,367)→(700,347)→(725,341)→(750,336) 持续斜升；
  // 上边在 x≈745 追上下边，坡道收尖；其后 (750,336)→(820,323)→(860,320) 是接入上方车道的拉平段。
  const landTop: EdgePoint[] = MUSASABI_EDGES.landTop.map(([x, y]) => [x, y]);
  const landBottom: EdgePoint[] = MUSASABI_EDGES.landBottom.map(([x, y]) => [x, y]);
  const launchStart = toT(MUSASABI_LAUNCH_PX.start);
  const launchEnd = toT(MUSASABI_LAUNCH_PX.end);
  const landStart = toT(MUSASABI.landStartPx);
  const landEnd = toT(MUSASABI.landEndPx);
  const landFlat = toT(MUSASABI.landEndPx);

  const laneEdges = Array.from({ length: 6 }, (_, index) => -HALF_WIDTH + index * LANE_WIDTH);
  const lanes = Array.from({ length: 5 }, (_, lane) => {
    const left: KLPoint[] = [];
    const right: KLPoint[] = [];
    for (let index = 0; index <= SAMPLES; index++) {
      const t = index / SAMPLES;
      const x = span * t;
      left.push(point(x, laneEdges[lane]!, 0));
      right.push(point(x, laneEdges[lane + 1]!, 0));
    }
    return { left, right };
  });

  // 两段都按官方俯视逐列扫描绘制：起跳段为官方左半短楔形，落地段为官方右半平行四边形，坡唇近似正对。
  const launch = polyBand(launchTop, launchBottom, MUSASABI_LAUNCH_PX.start, MUSASABI_LAUNCH_PX.end, 0, peakMm);
  const landing = polyBand(landTop, landBottom, MUSASABI.landStartPx, MUSASABI.landEndPx, peakMm, 0);
  lanes.push(launch, landing);

  const shape: KLSurfaceShape = {
    key: "musasabi-changer",
    kind: "changer",
    label: "飞鼠换道器",
    peak: peakMm,
    width: ROAD_WIDTH_MM,
    intentionalClearance: true,
    shellThickness: 6,
    lanes,
  };

  const localPath = Array.from({ length: SAMPLES + 1 }, (_, index) => point((span * index) / SAMPLES, 0));
  const elevation = Array.from({ length: SAMPLES + 1 }, (_, index) => {
    const t = index / SAMPLES;
    if (t < launchStart || t > landEnd) return { t, z: 0 };
    if (t <= launchEnd) return { t, z: peakMm * linear((t - launchStart) / (launchEnd - launchStart)) };
    if (t < landStart) return { t, z: peakMm };
    return { t, z: peakMm * (1 - linear((t - landStart) / (landEnd - landStart))) };
  });

  return {
    catalogId: "musasabi-changer",
    label: "飞鼠换道器",
    category: "难点",
    family: "changer",
    lengthMm,
    trackLengthMm: lengthMm * 5,
    localPath,
    elevation,
    inlet: { x: 0, y: 0, z: 0, heading: 0, pitch: 0, connector: "universal" },
    outlet: { x: span, y: 0, z: 0, heading: 0, pitch: 0, connector: "universal" },
    databaseShape: shape,
    physical: { unitsPerMm: UNITS_PER_MM, wallHeightMm: 50 },
    dimensions: { lengthMm, widthMm: ROAD_WIDTH_MM, roadWidthMm: 575, heightMm: peakMm },
    laneCounts: [5],
    source: "community-estimate",
  };
}

export const CUSTOM_CATALOG: Record<string, KLCatalogDef> = {
  "musasabi-changer": buildMusasabiChanger(),
};
