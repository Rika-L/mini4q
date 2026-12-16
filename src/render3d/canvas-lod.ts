import type { KLVisualFace, KLVisualScene } from "@/jiangmen";

/** 简化绘制配置：交互期间跳过细碎的面与线，只保留路面、护墙与地台轮廓。 */
export interface CanvasLodOptions {
  /** 交互中允许绘制的最大面数。超出部分按重要性截断。 */
  maxFaces: number;
  /** 交互中每条线保留的点位步长。 */
  lineStep: number;
}

export const CANVAS_INTERACTIVE_LOD: CanvasLodOptions = {
  maxFaces: 3200,
  lineStep: 3,
};

const KEEP_FIRST = new Set(["road", "wall", "base", "underside", "ground"]);

/** 同一场景与同一配置的 LOD 结果可复用；视图切换会重新调用但场景几何不变。 */
const lodCache = new WeakMap<KLVisualScene, Map<string, KLVisualScene>>();
const pickedFaces: KLVisualFace[] = [];

/** 固定空场景：损坏的场景容器不能作为 WeakMap 键，返回稳定的空场景供渲染路径直接使用。 */
const EMPTY_SCENE: KLVisualScene = {
  faces: [],
  lines: [],
  ground: [],
  supports: [],
  labels: [],
  difficultyLabels: [],
  roadPrints: [],
  bounds: { minX: 0, maxX: 0, minY: 0, maxY: 0 },
  extents: {},
  moduleCount: 0,
  crossings: [],
  cliffCuts: [],
} as KLVisualScene;

/**
 * 生成交互期间的简化场景。
 *
 * 场景会把每个面切成 4 点小四边形（渐变色多达上千种），完整赛道一次要 2.7 万个面、
 * 近 7 万次 Canvas 路径调用。拖动时逐帧全绘会明显卡顿。这里按类型保留主体面，
 * 控制总量后交给同一个渲染器，画法与配色不变，只是省略了部分细节。
 *
 * 不修改传入的 visual，避免影响固定视角的完整缓存。
 */
export function createInteractiveLod(visual: KLVisualScene, options: CanvasLodOptions = CANVAS_INTERACTIVE_LOD): KLVisualScene {
  // 场景可能来自损坏的缓存/props；非对象容器不能作为 WeakMap 键，
  // 直接回退到固定空场景，避免交互渲染抛错中断。
  if (!visual || typeof visual !== "object" || Array.isArray(visual)) return EMPTY_SCENE;
  const requested = options ?? CANVAS_INTERACTIVE_LOD;
  const lineStep = Number.isFinite(requested.lineStep) && requested.lineStep > 0 ? Math.max(1, Math.floor(requested.lineStep)) : 1;
  const maxFaces = Number.isFinite(requested.maxFaces) && requested.maxFaces > 0 ? Math.max(1, Math.floor(requested.maxFaces)) : CANVAS_INTERACTIVE_LOD.maxFaces;
  const cacheKey = `${maxFaces}:${lineStep}`;
  let byKey = lodCache.get(visual);
  if (byKey) {
    const cached = byKey.get(cacheKey);
    if (cached) return cached;
  } else {
    byKey = new Map();
    lodCache.set(visual, byKey);
  }
  const sourceFaces: unknown[] = Array.isArray(visual.faces) ? visual.faces : [];
  // 面列表可能来自导入/损坏场景；空项与非对象项不能参与类型分类，
  // 否则超限简化路径在读取 face.type 时会中断整个预览渲染。
  // 全部有效时保留原数组引用，维持未超限场景直接复用原对象的语义。
  let faces = sourceFaces as KLVisualFace[];
  for (let index = 0; index < sourceFaces.length; index++) {
    const face = sourceFaces[index];
    if (face && typeof face === "object") continue;
    faces = sourceFaces.filter((item) => item != null && typeof item === "object") as KLVisualFace[];
    break;
  }
  if (faces.length <= maxFaces) {
    const normalized = faces === visual.faces ? visual : { ...visual, faces };
    byKey.set(cacheKey, normalized);
    return normalized;
  }

  const important: KLVisualFace[] = [];
  const rest: KLVisualFace[] = [];
  for (let faceIndex = 0; faceIndex < faces.length; faceIndex++) {
    const face = faces[faceIndex]!;
    if (KEEP_FIRST.has(face.type)) important.push(face);
    else rest.push(face);
  }

  // 重要面仍可能超限，按原顺序等距抽样，保证空间分布均匀
  const fillPicked = (list: KLVisualFace[], limit: number) => {
    if (list.length <= limit) {
      for (let index = 0; index < list.length; index++) pickedFaces.push(list[index]!);
      return;
    }
    const step = list.length / limit;
    for (let i = 0; i < limit; i++) pickedFaces.push(list[Math.floor(i * step)]!);
  };

  const remaining = Math.max(0, maxFaces - important.length);
  pickedFaces.length = 0;
  fillPicked(important, maxFaces);
  fillPicked(rest, remaining);
  const kept = pickedFaces.slice();

  const lines: typeof visual.lines = [];
  const sourceLines: typeof visual.lines = visual.lines ?? [];
  for (let lineIndex = 0; lineIndex < sourceLines.length; lineIndex++) {
    const line = sourceLines[lineIndex]!;
    const points: unknown = line?.points;
    // 线条数据可能来自导入/损坏场景；缺失点集与无效点直接跳过，与其它渲染路径一致。
    if (!Array.isArray(points)) continue;
    const validPoints = points.filter((point): point is NonNullable<typeof points[number]> => point != null && typeof point === "object");
    if (validPoints.length < 2) continue;
    const sampled: typeof points = new Array(
      Math.min(validPoints.length, Math.ceil(validPoints.length / lineStep) + (lineStep > 1 ? 1 : 0)),
    );
    let sampledCount = 0;
    for (let index = 0; index < validPoints.length; index++) {
      if (index % lineStep === 0 || index === validPoints.length - 1) sampled[sampledCount++] = validPoints[index]!;
    }
    sampled.length = sampledCount;
    if (sampled.length >= 2) lines.push({ ...line, points: sampled });
  }

  const lod = {
    ...visual,
    faces: kept,
    lines,
    ground: Array.isArray(visual.ground) ? visual.ground.slice() : [],
    supports: Array.isArray(visual.supports) ? visual.supports.slice() : [],
    labels: [],
    difficultyLabels: [],
    roadPrints: Array.isArray(visual.roadPrints) ? visual.roadPrints.slice() : [],
  } as KLVisualScene;
  byKey.set(cacheKey, lod);
  return lod;
}
