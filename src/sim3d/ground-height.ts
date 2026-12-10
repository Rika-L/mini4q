/**
 * 射线命中高度的时序平滑。
 *
 * 车道 trimesh 是逐面三角化的，车在横坡/拱桥/断崖交界处会看到
 * “命中高度阶跃 → kinematic 刚体瞬移 → 视觉乱跳”。本模块把原始
 * 命中高度做有限的指数跟随 + 速度限幅：小抖动被吸收，真实坡度
 * 在几十毫秒内跟上，不会引入肉眼可见的滞后。
 *
 * 纯函数：不依赖 React / Rapier / three。
 */

export interface GroundHeightConfig {
  /** 平地跟随时间常数（秒），越小越跟手 */
  flatTau: number;
  /** 坡道跟随时间常数（秒），允许更快跟上高度变化 */
  slopeTau: number;
  /** 平地最大跟随速度（米/秒），用于吃掉阶跃 */
  flatMaxSpeed: number;
  /** 坡道最大跟随速度（米/秒） */
  slopeMaxSpeed: number;
  /** 误差小于该值时直接吸附，避免长期残差（米） */
  snapEpsilon: number;
  /** 单帧 delta 上限（秒），防止切后台回来一大步 */
  maxDelta: number;
}

export const DEFAULT_GROUND_HEIGHT_CONFIG: GroundHeightConfig = {
  flatTau: 0.08,
  slopeTau: 0.03,
  flatMaxSpeed: 3,
  slopeMaxSpeed: 8,
  snapEpsilon: 0.003,
  maxDelta: 0.05,
};

/**
 * 平滑一帧的路面高度。
 *
 * @param hitY 本帧射线命中高度（无命中时调用方传 fallback 路径高度）
 * @param previousY 上一帧平滑后的高度
 * @param delta 帧间隔（秒）
 * @param onSlope 车是否处在坡道上；坡道使用更短的响应时间
 * @param config 可选调参覆盖
 * @returns 本帧应使用的平滑高度（车体高度 = 返回值 + CAR_HEIGHT）
 */
export function smoothGroundHeight(
  hitY: number,
  previousY: number,
  delta: number,
  onSlope: boolean,
  config: Partial<GroundHeightConfig> = {},
): number {
  const cfg: GroundHeightConfig = { ...DEFAULT_GROUND_HEIGHT_CONFIG, ...config };

  if (!Number.isFinite(previousY)) return Number.isFinite(hitY) ? hitY : 0;
  if (!Number.isFinite(hitY)) return previousY;
  if (!Number.isFinite(delta) || delta <= 0) return previousY;

  const dt = Math.min(Math.max(delta, 0), Math.max(cfg.maxDelta, 1e-6));
  const error = hitY - previousY;
  if (Math.abs(error) <= cfg.snapEpsilon) return hitY;

  const tau = Math.max(1e-4, onSlope ? cfg.slopeTau : cfg.flatTau);
  const maxSpeed = Math.max(0, onSlope ? cfg.slopeMaxSpeed : cfg.flatMaxSpeed);
  const exponentialStep = error * (1 - Math.exp(-dt / tau));
  const maxStep = maxSpeed * dt;
  const step = Math.abs(exponentialStep) <= maxStep
    ? exponentialStep
    : Math.sign(error) * maxStep;
  const next = previousY + step;

  return Math.abs(hitY - next) <= cfg.snapEpsilon ? hitY : next;
}
