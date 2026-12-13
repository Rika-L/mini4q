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
  const lineStep = Number.isFinite(options.lineStep) && options.lineStep > 0 ? Math.max(1, Math.floor(options.lineStep)) : 1;
  const maxFaces = Number.isFinite(options.maxFaces) && options.maxFaces > 0 ? Math.max(1, Math.floor(options.maxFaces)) : CANVAS_INTERACTIVE_LOD.maxFaces;
  let byKey = lodCache.get(visual);
  if (byKey) {
    const cached = byKey.get(`${maxFaces}:${lineStep}`);
    if (cached) return cached;
  } else {
    byKey = new Map();
    lodCache.set(visual, byKey);
  }
  const faces = visual.faces as KLVisualFace[];
  if (faces.length <= maxFaces) {
    byKey.set(`${maxFaces}:${lineStep}`, visual);
    return visual;
  }

  const important: KLVisualFace[] = [];
  const rest: KLVisualFace[] = [];
  for (const face of faces) {
    if (KEEP_FIRST.has(face.type)) important.push(face);
    else rest.push(face);
  }

  // 重要面仍可能超限，按原顺序等距抽样，保证空间分布均匀
  const pick = (list: KLVisualFace[], limit: number) => {
    if (list.length <= limit) return list;
    const step = list.length / limit;
    const out: KLVisualFace[] = [];
    for (let i = 0; i < limit; i++) out.push(list[Math.floor(i * step)]!);
    return out;
  };

  const remaining = Math.max(0, maxFaces - important.length);
  pickedFaces.length = 0;
  for (const face of pick(important, maxFaces)) pickedFaces.push(face);
  for (const face of pick(rest, remaining)) pickedFaces.push(face);
  const kept = pickedFaces.slice();

  const lines: typeof visual.lines = [];
  for (const line of visual.lines) {
    const points = line.points;
    const sampled: typeof points = [];
    for (let index = 0; index < points.length; index++) {
      if (index % lineStep === 0 || index === points.length - 1) sampled.push(points[index]!);
    }
    if (sampled.length >= 2) lines.push({ ...line, points: sampled });
  }

  const lod = {
    ...visual,
    faces: kept,
    lines,
    labels: [],
    difficultyLabels: [],
  } as KLVisualScene;
  byKey.set(`${maxFaces}:${lineStep}`, lod);
  return lod;
}
