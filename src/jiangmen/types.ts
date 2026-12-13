/**
 * 江门四驱联盟渲染器的场景类型。
 *
 * 这些类型描述渲染内核的输入与输出：模块位姿、求解结果、可绘制场景。
 * 数据资产源自早期赛道数据库，但运行时与类型定义均不再依赖任何外部引擎。
 */

export interface KLPoint {
  x: number;
  y: number;
  z?: number;
  nx?: number;
  nz?: number;
  pitch?: number;
  heading?: number;
  [key: string]: unknown;
}

export interface KLPort extends KLPoint {
  heading: number;
  connector: string;
  acceptsConnectors?: string[];
  laneMap?: number[];
}

export interface KLSurfaceShape {
  key?: string;
  kind?: string;
  color?: string;
  heightColor?: boolean;
  heightPalette?: string;
  peak?: number;
  originZ?: number;
  fourUp?: boolean;
  profileStyle?: string;
  closedMesh?: boolean;
  intentionalClearance?: boolean;
  shellThickness?: number;
  rainbowRoundedTiltDeg?: number;
  lanes: Array<{ left: KLPoint[]; right: KLPoint[] }>;
  [key: string]: unknown;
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
  inlet: KLPort;
  outlet: KLPort;
  databaseShape: KLSurfaceShape;
  cliffDeckZ?: number;
  physical?: { unitsPerMm?: number; [key: string]: unknown };
  assets?: Record<string, string>;
  source?: string;
  [key: string]: unknown;
}

export interface KLModuleInput {
  id: string;
  catalogId: string;
  x: number;
  y: number;
  rotation: number;
  mirrored?: boolean;
  z?: number;
  portsReversed?: boolean;
  detachedFromModuleId?: string;
}

export interface KLConnection {
  from: string;
  to: string;
  fromPort: string;
  toPort: string;
  connected: boolean;
  reason?: string;
  [key: string]: unknown;
}

export interface KLModule {
  id: string;
  catalogId: string;
  mirrored: boolean;
  pose: { x: number; y: number; angle: number };
  inlet: KLPort;
  outlet: KLPort;
  centerline: KLPoint[];
  boundaries: KLPoint[][];
  databaseShape?: KLSurfaceShape;
  [key: string]: unknown;
}

export interface KLMesh {
  moduleId: string;
  laneIndex: number;
  left: KLPoint[];
  right: KLPoint[];
  points?: KLPoint[];
  wallHeight?: number;
  [key: string]: unknown;
}

export interface KLLayout {
  status: string;
  modules: KLModule[];
  connections: KLConnection[];
  lanes: Array<{ index: number; points: KLPoint[]; segments: unknown[] }>;
  meshes: KLMesh[];
  issues: Array<{ code: string; moduleIds?: string[] }>;
  dropConnections: unknown[];
  nearGaps?: unknown[];
  unmodeledElevation?: Set<string>;
  totalLengthMm?: number | null;
  totalTrackLengthMm?: number | null;
  dimensionsStatus?: string;
  [key: string]: unknown;
}

export interface KLVisualFace {
  type: string;
  moduleId?: string;
  fromModuleId?: string;
  toModuleId?: string;
  laneIndex?: number;
  wallSide?: string;
  portName?: string;
  points: KLPoint[];
  color: string;
  paintLayer?: number;
  strokeEdges?: boolean[];
  depthBias?: number;
  [key: string]: unknown;
}

export interface KLVisualLine {
  type?: string;
  moduleId?: string;
  color?: string;
  points: KLPoint[];
  paintLayer?: number;
  depthBias?: number;
  [key: string]: unknown;
}

export interface KLVisualLabel {
  moduleId?: string;
  text?: string;
  point?: KLPoint;
  [key: string]: unknown;
}

export interface KLVisualScene {
  faces: KLVisualFace[];
  lines: KLVisualLine[];
  ground: KLPoint[];
  supports: Array<{ moduleId?: string; from: KLPoint; to: KLPoint; visualOnly?: boolean }>;
  labels: KLVisualLabel[];
  difficultyLabels: KLVisualLabel[];
  roadPrints: Array<{ moduleId?: string; points: KLPoint[]; color?: string; text?: string }>;
  bounds: { minX: number; maxX: number; minY: number; maxY: number };
  extents: unknown;
  moduleCount: number;
  previewYaw?: number;
  crossings: unknown[];
  cliffCuts: KLPoint[];
  unknownModuleIds?: string[];
  hiddenAfterUnknownIds?: string[];
  visualSupportsOnly?: boolean;
  [key: string]: unknown;
}

export interface KLDrawOptions {
  moduleCount: number;
  selectedModuleId?: string;
  /** 多选时的其它选中模块，与 selectedModuleId 一并高亮 */
  selectedModuleIds?: readonly string[];
  showDifficultyLabels?: boolean;
  /** 交互时覆盖场景自带的固定取景角度，无需每帧克隆整个 scene。 */
  previewYaw?: number;
  zoom?: number;
  viewport?: { x: number; y: number };
  overlay?: boolean;
  difficultyToggle?: boolean;
  zoomControls?: boolean;
  showConnections?: boolean;
  [key: string]: unknown;
}

export interface KLTransform {
  scale: number;
  toScreen: (point: KLPoint) => { x: number; y: number };
  writeScreen?: (point: KLPoint, out: { x: number; y: number }) => void;
  toWorld: (point: { x: number; y: number }) => KLPoint;
}

/** 原 drawTrack2D 的 dragPreview 参数：拖动中的模块位姿 */
export interface KLDragPreview {
  moduleId: string;
  x: number;
  y: number;
}

export interface KLDraw2DOptions {
  zoom?: number;
  viewport?: { x: number; y: number };
  displayScale?: number;
  transform?: KLTransform;
  selectedModuleId?: string;
  replacementTargetIds?: string[];
  excludeModuleId?: string;
  dragPreview?: KLDragPreview;
  clear?: boolean;
  showConnections?: boolean;
  showDifficultyLabels?: boolean;
  showGrid?: boolean;
  labelReserved?: Array<{ x: number; y: number; width: number; height: number }>;
  disclaimer?: boolean;
  partnerMark?: CanvasImageSource | null;
  minZoom?: number;
  maxZoom?: number;
  bottom?: number;
  emptyState?: boolean;
  overlay?: boolean;
  padding?: number;
  /** 高度色由调用方注入；家族色使用默认取色函数 */
  surfaceColor?: (shape: KLSurfaceShape, z: number, t: number) => string;
  [key: string]: unknown;
}
