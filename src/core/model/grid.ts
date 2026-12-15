/** 可选网格步长（厘米）。编辑器状态、工具栏与 2D 渲染共用同一组值，避免口径漂移。 */
export const GRID_STEPS = [1, 5, 10, 20, 50, 100] as const;

/** 把任意网格步长归一到最接近的预设值；非法值回退到默认 10cm。 */
export function normalizeGridStep(step: number): number {
  return GRID_STEPS.find((value) => value === step) ?? 10;
}
