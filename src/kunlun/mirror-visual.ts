import type { KLVisualScene } from "./index";

type PlainObject = Record<string, unknown>;

/**
 * 昆仑 Canvas 投影把世界 y 画向屏幕下方（`y' = ... + cos(yaw)·sin(pitch)·y`），
 * 而编辑器 2D 适配层把 y 翻成向上。同一条赛道在 Canvas 里相对 2D 的弯道转向
 * 会左右相反。这里在 Canvas 绘制前镜像场景的 y 坐标，使两个视图方向一致。
 *
 * 只在绘制用的场景副本上生效：昆仑的求解、场景构建和 2D 视图完全不动，
 * 也不会写回 src/kunlun 的生成文件。
 */
function mirrorCoordinate(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(mirrorCoordinate);
  if (!value || typeof value !== "object") return value;

  const source = value as PlainObject;
  const result: PlainObject = {};
  for (const [key, item] of Object.entries(source)) {
    // bounds / extents 的 y 区间要在下面按 min/max 互换后取反
    if (key === "minY" || key === "maxY") continue;
    result[key] = mirrorCoordinate(item);
  }

  if (typeof source.x === "number" && typeof source.y === "number") {
    result.y = -source.y;
  }
  if (typeof source.minY === "number" && typeof source.maxY === "number") {
    result.minY = -source.maxY;
    result.maxY = -source.minY;
  }
  return result;
}

/** 返回 y 轴镜像后的场景副本（输入对象保持不变） */
export function mirrorVisualY(visual: KLVisualScene): KLVisualScene {
  return mirrorCoordinate(visual) as KLVisualScene;
}
