import { mixColor, ROAD_THICKNESS, type Face, type FaceBounds, type FaceLabel, type TrackFaces } from "./geometry";
import { appendProjectedPolygon, fitProjection, project, SCENE_BACKGROUND, sortFaces, YAW, type Projected } from "./isometric";

/**
 * 固定视角预览（Canvas 2D 画法，与昆仑四驱赛道设计师一致）。
 *
 * 与 three.js 场景共用 `buildTrackFaces` 的同一份面：深蓝背景、深灰地台、按远近排序平涂的赛道、
 * 选中模块高亮、难点标注。视角固定为方位 36°、俯角 30°，整条赛道始终完整落在画面里。
 * 这是自由环绕之外的轻量替代：不创建 WebGL 上下文，任意设备上渲染结果一致。
 */

type Vec3 = [number, number, number];

/** 选中模块的高亮色，与 three.js 场景一致 */
export const SELECT_COLOR = "#38bdf8";

/** 标注文本宽度缓存：标签文本集合稳定，跨帧复用避免重复 measureText。 */
const textWidths = new Map<string, number>();

function safeProperty(entity: object, property: string): unknown {
  try {
    return (entity as Record<string, unknown>)[property];
  } catch {
    return undefined;
  }
}

function selectColor(color: string, ratio: number): string {
  return mixColor(color, SELECT_COLOR, ratio);
}

/** 地台比赛道占地每侧多出的距离、厚度（米）与顶面内缩距离 */
const PLATE_MARGIN = 0.35;
const PLATE_THICKNESS = 0.04;
const PLATE_INSET = 0.03;
const PLATE_RIM = "#2b3644";
const PLATE_TOP = "#242e3a";
const PLATE_SIDE = "#1f2834";

const LABEL_LINE = "#7dd3fc";
const LABEL_BG = "rgba(15, 30, 51, 0.9)";
const LABEL_BORDER = "rgba(125, 211, 252, 0.8)";
const LABEL_TEXT = "#f0f9ff";
const LABEL_FONT = "12px ui-sans-serif, system-ui, -apple-system, sans-serif";
const LABEL_HEIGHT = 22;
const LABEL_PADDING_X = 8;
/** 标注引线长度（像素），相邻标注高低错开避免重叠 */
const LABEL_LIFT = [22, 42] as const;

/** 取景边距（像素） */
const VIEW_PADDING = 28;

interface FixedViewCache {
  plate: Face[];
  projected: Projected[][];
  order: number[];
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

/** 投影与排序只依赖面集合；TrackFaces 不可变，切换选中或尺寸时复用缓存。 */
const fixedViewCache = new WeakMap<TrackFaces, FixedViewCache>();

function cachedFixedView(track: TrackFaces): FixedViewCache {
  const cached = fixedViewCache.get(track);
  if (cached) return cached;
  const faces: readonly Face[] = Array.isArray(track.faces) ? track.faces : [];
  const plate = plateFaces(track.bounds ?? EMPTY_BOUNDS);
  const projected: Projected[][] = new Array(plate.length + faces.length);
  let index = 0;
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  const projectFaces = (faces: readonly Face[]) => {
    for (let faceIndex = 0; faceIndex < faces.length; faceIndex++) {
      const face = faces[faceIndex]!;
      // 面可能来自导入/调试数据：null 面、缺失或非数组 points 不能让整个预览抛错。
      const source: unknown = face && typeof face === "object" ? face.points : null;
      if (!Array.isArray(source)) {
        projected[index++] = [];
        continue;
      }
      const points: Projected[] = [];
      for (let pointIndex = 0; pointIndex < source.length; pointIndex++) {
        const point = source[pointIndex] as Vec3 | undefined;
        if (!point || !Number.isFinite(point[0]) || !Number.isFinite(point[1]) || !Number.isFinite(point[2])) continue;
        const projectedPoint = project(point);
        points.push(projectedPoint);
        const pointX = projectedPoint.x;
        const pointY = projectedPoint.y;
        if (pointX < minX) minX = pointX;
        if (pointX > maxX) maxX = pointX;
        if (pointY < minY) minY = pointY;
        if (pointY > maxY) maxY = pointY;
      }
      projected[index++] = points;
    }
  };
  projectFaces(plate);
  projectFaces(faces);
  const built: FixedViewCache = {
    plate,
    projected,
    order: sortFaces(faces),
    minX,
    maxX,
    minY,
    maxY,
  };
  fixedViewCache.set(track, built);
  return built;
}

/** 相机的水平朝向（three.js 坐标的 x、z 分量）：地台侧面朝向这一侧时才可见 */
const TOWARD_CAMERA: [number, number] = [Math.sin(YAW), Math.cos(YAW)];

const EMPTY_BOUNDS: FaceBounds = { minX: 0, maxX: 0, minZ: 0, maxZ: 0, maxY: 0 };

export interface Viewport {
  width: number;
  height: number;
  dpr: number;
}

/** 深灰色地台的面：顶面一圈边框、内嵌顶面、朝向相机的两个侧面 */
export function plateFaces(bounds: FaceBounds): Face[] {
  const top = -ROAD_THICKNESS;
  const bottom = top - PLATE_THICKNESS;
  // 包围盒可能来自损坏的导入数据；非有限值会让地台顶点变成 NaN/Infinity，
  // 进而污染取景。回退到 0，保持地台尺寸有限且与正常数据的中心一致。
  const finiteBound = (value: number): number => Number.isFinite(value) ? value : 0;
  const x0 = finiteBound(bounds.minX) - PLATE_MARGIN;
  const x1 = finiteBound(bounds.maxX) + PLATE_MARGIN;
  const z0 = finiteBound(bounds.minZ) - PLATE_MARGIN;
  const z1 = finiteBound(bounds.maxZ) + PLATE_MARGIN;
  const faces: Face[] = [
    { type: "base", color: PLATE_RIM, pieceUid: "", points: [[x0, top, z0], [x1, top, z0], [x1, top, z1], [x0, top, z1]] },
  ];
  const inset = PLATE_INSET;
  faces.push({
    type: "base",
    color: PLATE_TOP,
    pieceUid: "",
    points: [
      [x0 + inset, top, z0 + inset],
      [x1 - inset, top, z0 + inset],
      [x1 - inset, top, z1 - inset],
      [x0 + inset, top, z1 - inset],
    ],
  });

  // 四个侧面：顶边两个端点 + 它们垂直落到台底的对应点；外法线朝向相机的那两面可见
  const sides: { edge: [Vec3, Vec3]; normal: [number, number] }[] = [
    { edge: [[x0, top, z0], [x1, top, z0]], normal: [0, -1] },
    { edge: [[x1, top, z0], [x1, top, z1]], normal: [1, 0] },
    { edge: [[x1, top, z1], [x0, top, z1]], normal: [0, 1] },
    { edge: [[x0, top, z1], [x0, top, z0]], normal: [-1, 0] },
  ];
  for (let sideIndex = 0; sideIndex < sides.length; sideIndex++) {
    const { edge, normal } = sides[sideIndex]!;
    if (normal[0] * TOWARD_CAMERA[0] + normal[1] * TOWARD_CAMERA[1] <= 0) continue;
    const [a, b] = edge;
    faces.push({
      type: "base",
      color: PLATE_SIDE,
      pieceUid: "",
      points: [[...a], [a[0], bottom, a[2]], [b[0], bottom, b[2]], [...b]],
    });
  }
  return faces;
}

function roundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, width: number, height: number, radius: number): void {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + width - radius, y);
  ctx.arcTo(x + width, y, x + width, y + radius, radius);
  ctx.lineTo(x + width, y + height - radius);
  ctx.arcTo(x + width, y + height, x + width - radius, y + height, radius);
  ctx.lineTo(x + radius, y + height);
  ctx.arcTo(x, y + height, x, y + height - radius, radius);
  ctx.lineTo(x, y + radius);
  ctx.arcTo(x, y, x + radius, y, radius);
  ctx.closePath();
}

/** 难点模块的名称标注：从模块最高处引一条短线，顶端是名称标签 */
function drawLabels(ctx: CanvasRenderingContext2D, labels: readonly FaceLabel[], toScreen: (point: Projected) => { x: number; y: number }): void {
  let drawnIndex = 0;
  ctx.font = LABEL_FONT;
  ctx.textBaseline = "middle";
  for (let index = 0; index < labels.length; index++) {
    const label = labels[index]!;
    // 标注项可能来自损坏的导入数据；null 项不能中断其余标注的绘制。
    if (!label || typeof label !== "object") continue;
    const anchor = safeProperty(label, "anchor");
    if (!Array.isArray(anchor) || anchor.length < 3 || !anchor.every((coordinate) => Number.isFinite(coordinate))) continue;
    const base = toScreen(project(anchor as Vec3));
    if (!Number.isFinite(base.x) || !Number.isFinite(base.y)) continue;
    const labelText = safeProperty(label, "text");
    let rawText: string;
    if (typeof labelText === "string") {
      rawText = labelText;
    } else {
      // 文本可能来自损坏的导入数据；非字符串转换本身抛错时按占位文本处理，
      // 不让一条坏标注中断整张固定视角预览。
      try {
        rawText = typeof labelText === "symbol" ? "" : String(labelText ?? "");
      } catch {
        rawText = "";
      }
    }
    const text = rawText.trim() || "标注";
    const lift = LABEL_LIFT[drawnIndex % LABEL_LIFT.length]!;
    ctx.strokeStyle = LABEL_LINE;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(base.x, base.y - 3);
    ctx.lineTo(base.x, base.y - lift);
    ctx.stroke();

    let textWidth = textWidths.get(text);
    if (textWidth === undefined) {
      textWidth = ctx.measureText(text).width;
      if (textWidths.size >= 512) {
        const oldest = textWidths.keys().next().value;
        if (oldest !== undefined) textWidths.delete(oldest);
      }
      textWidths.set(text, textWidth);
    }
    const width = textWidth + LABEL_PADDING_X * 2;
    const left = base.x - width / 2;
    const top = base.y - lift - LABEL_HEIGHT - 4;
    roundedRect(ctx, left, top, width, LABEL_HEIGHT, LABEL_HEIGHT / 2);
    ctx.fillStyle = LABEL_BG;
    ctx.fill();
    ctx.strokeStyle = LABEL_BORDER;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = LABEL_TEXT;
    ctx.fillText(text, left + LABEL_PADDING_X, top + LABEL_HEIGHT / 2);
    drawnIndex++;
  }
}

/** 把整条赛道按固定视角画满画布 */
export function drawFixedView(
  ctx: CanvasRenderingContext2D,
  track: TrackFaces,
  viewport: Viewport,
  options: { selectedUid: string | null; showLabels: boolean },
): void {
  // 画布尺寸与 dpr 来自布局/设备；非法值会让 setTransform/fillRect 与后续所有坐标变成 NaN。
  const width = Number.isFinite(viewport.width) ? Math.max(0, viewport.width) : 0;
  const height = Number.isFinite(viewport.height) ? Math.max(0, viewport.height) : 0;
  const safeDpr = Number.isFinite(viewport.dpr) && viewport.dpr > 0 ? viewport.dpr : 1;
  ctx.setTransform(safeDpr, 0, 0, safeDpr, 0, 0);
  ctx.fillStyle = SCENE_BACKGROUND;
  ctx.fillRect(0, 0, width, height);
  const faces: readonly Face[] = Array.isArray(track.faces) ? track.faces : [];
  if (faces.length === 0) return;

  // 地台先画：它在最低处，任何赛道面都在它上方，不会遮挡赛道
  const { plate, projected, order, minX, maxX, minY, maxY } = cachedFixedView(track);
  // 与 drawPieceIsometric/drawVisualIsometric 共用同一套取景公式，避免两处漂移。
  const fit = fitProjection(null, width, height, VIEW_PADDING, { minX, maxX, minY, maxY });
  const { scale: fitScale, offsetX: fitOffsetX, offsetY: fitOffsetY } = fit;
  for (let index = 0; index < plate.length; index++) {
    const points = projected[index]!;
    ctx.beginPath();
    if (!appendProjectedPolygon(ctx, points, fitScale, fitOffsetX, fitOffsetY)) continue;
    ctx.fillStyle = plate[index]!.color;
    ctx.fill();
  }

  // 选中的模块：路面染上高亮色；分层零件（彩虹换道器）保留原本的配色，只轻微提亮
  const { selectedUid } = options;
  const selectedHasArch = selectedUid !== null && track.archUids instanceof Set && track.archUids.has(selectedUid);
  const plateCount = plate.length;
  let batchColor: string | null = null;
  for (let orderIndex = 0; orderIndex < order.length; orderIndex++) {
    const index = order[orderIndex]!;
    const face = faces[index]!;
    const points = projected[plateCount + index]!;
    // 导入/损坏面的投影点缺失或非有限时不能参与批量 path；否则提前换色会丢掉上一批已累积的面。
    if (points.length < 3 || !points.every((point) => Number.isFinite(point.x) && Number.isFinite(point.y))) continue;
    if (!face || typeof face !== "object") continue;
    const pieceUid = safeProperty(face, "pieceUid");
    const faceType = safeProperty(face, "type");
    const faceColor = safeProperty(face, "color");
    const isSelected = pieceUid === selectedUid && faceType === "road";
    const color = isSelected && typeof faceColor === "string"
      ? selectColor(faceColor, selectedHasArch ? 0.08 : 0.6)
      : typeof faceColor === "string" ? faceColor : "#ffffff";
    if (color !== batchColor) {
      if (batchColor !== null) ctx.fill();
      ctx.beginPath();
      ctx.fillStyle = color;
      batchColor = color;
    }
    appendProjectedPolygon(ctx, points, fitScale, fitOffsetX, fitOffsetY);
  }
  if (batchColor !== null) ctx.fill();

  if (options.showLabels) {
    const toScreen = (point: Projected) => ({ x: point.x * fitScale + fitOffsetX, y: point.y * fitScale + fitOffsetY });
    drawLabels(ctx, Array.isArray(track.labels) ? track.labels : [], toScreen);
  }
}
