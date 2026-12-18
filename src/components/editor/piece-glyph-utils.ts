import type { HeightSpec } from "@/core/model/types";
import { finiteNumberOrZero } from "@/components/finite-number";

const TAU = 2 * Math.PI;

/** 兼容画法的小剖面固定采样数，与 polyline 的点数保持一致。 */
export const FALLBACK_PROFILE_STEPS = 16;
const MAX_FALLBACK_PROFILE_STEPS = 1024;

/** 兼容画法在比例 t 处的相对高度，缩放到 -1～1.5 之间。 */
export function fallbackProfileHeight(height: HeightSpec, t: number): number {
  const rawRatio = finiteNumberOrZero(t);
  // 比例来自采样规范化，正常在 [0,1]；持久化/调用方传入越界值时外推会画出畸形
  // 剖面（例如 t=-3 时 extrapolate 出 -8.4），统一钳制到端点。
  const ratio = Math.min(1, Math.max(0, rawRatio));
  // 高度定义可能来自损坏的导入数据或旧版持久化零件；读取 kind 前校验容器，
  // null/原始值会把 .kind 读取变成 TypeError 中断整张零件缩略图。
  if (!height || typeof height !== "object") return 0;
  let result: number;
  switch (height.kind) {
    case "flat":
      return 0;
    case "slope":
      result = (ratio - 0.5) * Math.sign(finiteNumberOrZero(height.rise)) * 1.2;
      break;
    case "hump":
      result = Math.sin(Math.PI * finiteNumberOrZero(height.peaks) * ratio) ** 2 * 1.4;
      break;
    case "wave":
      result = Math.sin(TAU * finiteNumberOrZero(height.cycles) * ratio);
      break;
    case "drop":
      result = ratio < 1 ? 1.2 : -0.8;
      break;
    case "profile": {
      const samples = height.samples;
      // 自定义剖面的采样容器来自持久化/导入数据；非数组时按地面处理，
      // 否则 length / 索引取值会让整个零件库缩略图渲染失败。
      if (!Array.isArray(samples)) return 0;
      const maxIndex = samples.length - 2;
      if (maxIndex < 0) return 0;
      let max = 0.001;
      for (let index = 0; index < samples.length; index++) {
        const magnitude = Math.abs(finiteNumberOrZero(samples[index]!));
        if (magnitude > max) max = magnitude;
      }
      const position = ratio * (samples.length - 1);
      const lower = Math.min(Math.max(Math.floor(position), 0), maxIndex);
      const from = finiteNumberOrZero(samples[lower]!);
      const to = finiteNumberOrZero(samples[lower + 1]!);
      result = ((from + (to - from) * (position - lower)) / max) * 1.4;
      break;
    }
  }
  return Number.isFinite(result) ? result : 0;
}

/** 生成兼容画法的 polyline 点串；非有限高度数据只影响单个点，不污染整条折线。 */
export function fallbackProfilePoints(height: HeightSpec, steps = FALLBACK_PROFILE_STEPS): string {
  const count = Number.isFinite(steps) && steps > 0
    ? Math.min(MAX_FALLBACK_PROFILE_STEPS, Math.max(1, Math.floor(steps)))
    : FALLBACK_PROFILE_STEPS;
  const points: string[] = new Array(count + 1);
  for (let index = 0; index <= count; index++) {
    const t = index / count;
    const z = fallbackProfileHeight(height, t);
    points[index] = `${(6 + t * 36).toFixed(1)},${(9 - z * 6).toFixed(1)}`;
  }
  return points.join(" ");
}
