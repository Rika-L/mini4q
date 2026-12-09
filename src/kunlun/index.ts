/* eslint-disable */
// @ts-nocheck
/**
 * 昆仑四驱 Canvas 引擎的类型化入口。
 *
 * src/kunlun/*.js 是从小程序解包代码机械转换的 ES 模块（见 tools/import-kunlun.cjs），
 * 业务逻辑保持原样；此文件只暴露本项目需要的接口和类型，避免调用方接触内部实现。
 */
import runtime from "./track-database-runtime";
import geometry from "./track-geometry";
import scene from "./track-scene";
import renderer from "./canvas-renderer";
import surfaceColors from "./track-database-colors";

export interface KLPoint {
  x: number;
  y: number;
  z?: number;
  nx?: number;
  nz?: number;
}

export interface KLModuleInput {
  id: string;
  catalogId: string;
  x: number;
  y: number;
  rotation: number;
  mirrored?: boolean;
  /** 高度，单位 = 1/0.12 mm */
  z?: number;
  /** 反向连接：入口用模块的 outlet，出口用 inlet */
  portsReversed?: boolean;
  detachedFromModuleId?: string;
}

export interface KLCatalogDef {
  catalogId: string;
  label: string;
  category: string;
  family: string;
  lengthMm: number;
  trackLengthMm: number;
  localPath: KLPoint[];
  elevation: Array<{ t: number; z: number }>;
  inlet: { x: number; y: number; z?: number; heading: number; connector: string };
  outlet: { x: number; y: number; z?: number; heading: number; connector: string };
  databaseShape: {
    kind: string;
    key: string;
    peak: number;
    delta: number;
    angle: number;
    color?: string;
    originZ?: number;
    fourUp?: boolean;
    profileStyle?: string;
    heightPalette?: string;
    heightColor?: boolean;
    lanes: Array<{ left: KLPoint[]; right: KLPoint[] }>;
  };
  cliffDeckZ?: number;
}

export interface KLConnection {
  from: string;
  to: string;
  fromPort: string;
  toPort: string;
  connected: boolean;
  reason?: string;
}

export interface KLLayout {
  status: string;
  modules: Array<{
    id: string;
    catalogId: string;
    mirrored: boolean;
    pose: { x: number; y: number; angle: number };
    inlet: Required<Pick<KLPoint, "x" | "y" | "z">> & { heading: number };
    outlet: Required<Pick<KLPoint, "x" | "y" | "z">> & { heading: number };
    centerline: KLPoint[];
    boundaries: KLPoint[][];
    databaseShape?: KLCatalogDef["databaseShape"];
  }>;
  connections: KLConnection[];
  meshes: Array<{ moduleId: string; laneIndex: number; left: KLPoint[]; right: KLPoint[] }>;
  issues: Array<{ code: string; moduleIds?: string[] }>;
  dropConnections: unknown[];
  nearGaps?: unknown[];
  moduleCount?: number;
}

export interface KLVisualFace {
  type: string;
  moduleId?: string;
  points: KLPoint[];
  color: string;
  paintLayer?: number;
  strokeEdges?: boolean[];
}

export interface KLVisualScene {
  faces: KLVisualFace[];
  lines: Array<{ points: KLPoint[]; color?: string }>;
  ground: KLPoint[][];
  supports: Array<{ from: KLPoint; to: KLPoint }>;
  labels: unknown[];
  difficultyLabels: Array<{ text?: string; point?: KLPoint; moduleId?: string }>;
  roadPrints: unknown[];
  bounds: { minX: number; maxX: number; minY: number; maxY: number };
  extents: unknown;
  moduleCount: number;
  /** 显式设置后渲染器不再自动选角，供自由视角接管 */
  previewYaw?: number;
  crossings: unknown[];
  cliffCuts: unknown[];
}

export interface KLDrawOptions {
  zoom?: number;
  viewport?: { x: number; y: number };
  moduleCount: number;
  selectedModuleId?: string;
  showDifficultyLabels?: boolean;
  [key: string]: unknown;
}

/** 昆仑 2D 编辑器渲染选项；transform 可覆盖默认的昆仑坐标系变换 */
export interface KLDraw2DOptions {
  zoom?: number;
  viewport?: { x: number; y: number };
  displayScale?: number;
  transform?: {
    scale: number;
    toScreen: (p: KLPoint) => { x: number; y: number };
    toWorld: (p: { x: number; y: number }) => KLPoint;
  };
  selectedModuleId?: string;
  replacementTargetIds?: string[];
  excludeModuleId?: string;
  showConnections?: boolean;
  showDifficultyLabels?: boolean;
  showGrid?: boolean;
  labelReserved?: Array<{ x: number; y: number; width: number; height: number }>;
  emptyState?: boolean;
  overlay?: boolean;
  [key: string]: unknown;
}

/** 五轨模块目录（45 个模块），来自昆仑的「赛道数据库正式版 V2」 */
export const catalog5 = runtime.resolveCatalog(runtime.catalog, 5) as Record<string, KLCatalogDef>;
/** 完整目录，供场景构建使用 */
export const kunlunCatalog = runtime.catalog as Record<string, Record<number, KLCatalogDef>>;

export function solveTrackLayout(modules: KLModuleInput[], customDefinitions?: Record<string, KLCatalogDef>): KLLayout {
  return geometry.solveTrackLayout(
    { laneCount: 5, layoutMode: "spatial", modules, customDefinitions },
    kunlunCatalog,
  ) as KLLayout;
}

export function buildTrackVisualScene(layout: KLLayout, catalog?: Record<string, KLCatalogDef>): KLVisualScene {
  return scene.buildTrackVisualScene(layout, catalog ?? kunlunCatalog) as KLVisualScene;
}

export function drawTrack3D(ctx: CanvasRenderingContext2D, width: number, height: number, visual: KLVisualScene, options: KLDrawOptions): void {
  renderer.drawTrack3D(ctx, width, height, visual, options);
}

/**
 * 昆仑 3D 场景取色时传入的是模块局部高度 + originZ，瀑布坡整段都会贴着 peak
 * 而被判成紫色。这里给昆仑场景构建注入「全局海拔取色」，与编辑器 2D 高度色
 * 使用同一套口径；起跑线、断崖仍是语义颜色，保持昆仑原样。
 */
export interface KLSurfaceShape {
  key?: string;
  kind?: string;
  heightColor?: boolean;
  color?: string;
  peak?: number;
  originZ?: number;
  heightPalette?: string;
}

export type KLProjectHeightColor = (
  worldZMm: number,
  shape: KLSurfaceShape,
  localZMm: number,
  t: number,
) => string;

const colorModule = surfaceColors as unknown as {
  projectHeightColor: KLProjectHeightColor | null;
  surfaceColor: (shape: KLSurfaceShape, z: number, t: number) => string;
};

export function withKunlunHeightColor<T>(heightColor: (zMm: number) => string, draw: () => T): T {
  const previous = colorModule.projectHeightColor;
  colorModule.projectHeightColor = (worldZMm, shape, localZMm, t) => {
    if (shape.key === "start" || shape.kind === "cliff") {
      return colorModule.surfaceColor(shape, localZMm, t);
    }
    return heightColor(worldZMm);
  };
  try {
    return draw();
  } finally {
    colorModule.projectHeightColor = previous;
  }
}

/**
 * 昆仑 2D 编辑器原始绘制：逐车道足迹、高度配色、接缝盖片、起跑线、选中高亮。
 *
 * 昆仑编译产物的 drawTrack2DBase 把选项放在第 7 个参数（第 6 个参数是未使用的
 * catalog 位），所以这里补一个占位参数，确保 transform / overlay / showGrid 生效。
 */
function drawTrack2DBaseRaw(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  layout: KLLayout,
  catalog: Record<string, KLCatalogDef>,
  options: KLDraw2DOptions,
): void {
  renderer.drawTrack2DBase(ctx, width, height, layout, catalog, {}, options);
}

export const drawTrack2D = drawTrack2DBaseRaw;
export const drawTrack2DBase = drawTrack2DBaseRaw;

/** 昆仑模块缩略图绘制：自动适应给定画布，不绘制网格与编辑器浮层 */
export function drawTrack2DPreview(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  layout: KLLayout,
  catalog: Record<string, KLCatalogDef>,
  options: KLDraw2DOptions = {},
): void {
  renderer.drawTrack2DPreview(ctx, width, height, layout, catalog, {}, options);
}
