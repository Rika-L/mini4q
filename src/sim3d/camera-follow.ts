import { clamp } from "@/lib/math";
import { angleDelta } from "@/lib/angle";

export { angleDelta };

/** Exponential smoothing that is stable when the frame rate changes. */
export function smoothFactor(delta: number, timeConstant: number): number {
  if (!Number.isFinite(delta)) return 0;
  if (!Number.isFinite(timeConstant) || timeConstant <= 0) return 1;
  return 1 - Math.exp(-Math.max(0, delta) / timeConstant);
}

export interface FollowCameraState {
  yaw: number;
  ready: boolean;
}

export interface FollowCameraSample {
  yaw: number;
  /** Optional planar speed, used to add a little chase-view yaw lag at speed. */
  speed?: number;
}

export interface FollowCameraOptions {
  /** Ignore a jump larger than this and snap the camera to the new heading. */
  teleportThreshold?: number;
  /** Seconds for the camera heading to catch up with the car. */
  yawTimeConstant?: number;
  /** Maximum camera yaw rate in rad/s, including a single long frame. */
  maxYawRate?: number;
  /** Disable the high-speed chase lag for a view that must track the nose. */
  ignoreSpeedLag?: boolean;
}

/**
 * Onboard camera tuning for a given playback rate.
 *
 * Physics advances in simulated time, so both the smoothing time constant and
 * the yaw-rate cap must scale with the rate or the view lags the car nose at
 * 2x. Lane/reset realignment is the exception: its larger rotation is kept on
 * a fixed, gentle cap so the transition reads as a turn rather than a whip.
 */
export function onboardCameraOptions(rate: number, realigning: boolean): FollowCameraOptions {
  const safeRate = Number.isFinite(rate) && rate > 0 ? rate : 1;
  return {
    yawTimeConstant: 0.02 / safeRate,
    teleportThreshold: Math.PI,
    maxYawRate: realigning ? 5 : 5 * safeRate,
    ignoreSpeedLag: true,
  };
}

function optionsCacheKey(rate: number, realigning: boolean): number {
  const safeRate = Number.isFinite(rate) && rate > 0 ? rate : 1;
  return safeRate;
}

/**
 * 按 realigning 维度拆成两个缓存：原先 rate*2+flag 的编码会把
 * 0.5× 正校准 (key 2) 与 1× 非校准 (key 2) 撞到同一项，让 0.5× 校准期间
 * 拿到错误的跟随调参。分开存储后任意 rate 都不会因布尔维度串味。
 */
type OptionsCache = { normal: Map<number, FollowCameraOptions>; realigning: Map<number, FollowCameraOptions> };
const newOptionsCache = (): OptionsCache => ({ normal: new Map(), realigning: new Map() });
const onboardOptionsCache = newOptionsCache();
/** 逐帧相机跟随复用调参对象；rate/realigning 取值有限，缓存命中即可免去每帧分配。 */
export function cachedOnboardCameraOptions(rate: number, realigning: boolean): FollowCameraOptions {
  const key = optionsCacheKey(rate, realigning);
  const cache = realigning ? onboardOptionsCache.realigning : onboardOptionsCache.normal;
  const cached = cache.get(key);
  if (cached) return cached;
  const built = onboardCameraOptions(rate, realigning);
  cache.set(key, built);
  return built;
}

/**
 * Chase camera tuning for a given playback rate.
 *
 * Without rate scaling the yaw smoothing time constant and speed-lag
 * multiplier stay fixed in real time while the car's heading changes 2x as
 * fast per rendered frame at 2x playback. Measured browser alignment error
 * roughly doubled (mean 15.6 deg at 1x vs 30.7 deg at 2x, p95 43.7 vs 69.6
 * deg), so the chase view looked unstable only at higher rates. Convert both
 * response terms to simulated-time semantics: a faster playback shortens the
 * real-time time constant and lets the cap keep up with the quicker heading
 * change. The gentle lane/reset realign cap stays fixed so transitions do not
 * become a whip at 2x.
 */
export function followCameraOptions(rate: number, realigning: boolean): FollowCameraOptions {
  const safeRate = Number.isFinite(rate) && rate > 0 ? rate : 1;
  return {
    yawTimeConstant: (realigning ? 0.12 : 0.25) / safeRate,
    maxYawRate: realigning ? 8 : 8 * safeRate,
  };
}

const teleportFollowOptionsCache = newOptionsCache();
/** 带 teleport 阈值的跟随调参，供每帧追尾相机复用。 */
export function cachedTeleportFollowCameraOptions(rate: number, realigning: boolean): FollowCameraOptions {
  const key = optionsCacheKey(rate, realigning);
  const cache = realigning ? teleportFollowOptionsCache.realigning : teleportFollowOptionsCache.normal;
  const cached = cache.get(key);
  if (cached) return cached;
  const built: FollowCameraOptions = { teleportThreshold: Math.PI, ...followCameraOptions(rate, realigning) };
  cache.set(key, built);
  return built;
}

/**
 * Chase-camera position smoothing time constant for a given playback rate.
 *
 * Position lerps use the real rendered frame delta, so a fixed real-time
 * constant makes the car cover twice the simulated distance per frame at 2x
 * and the steady-state target/eye lag doubles with it (measured target lag
 * 0.55 m at 1x vs 1.04 m at 2x). Dividing by rate keeps the lag a property of
 * simulated distance, consistent with the yaw response above.
 */
export function followPositionTimeConstant(baseSeconds: number, rate: number): number {
  if (!Number.isFinite(baseSeconds) || baseSeconds <= 0) return 0;
  const safeRate = Number.isFinite(rate) && rate > 0 ? rate : 1;
  return baseSeconds / safeRate;
}

/**
 * Smooth the car heading for the chase camera.
 *
 * The old modulo expression kept the sign of the dividend, so wrapping at
 * -PI/+PI produced an almost full turn instead of the short way around. Use
 * a symmetric shortest-angle delta and snap only for genuine teleports so
 * ordinary lane changes stay smooth.
 */
export function stepFollowCameraYaw(
  state: FollowCameraState,
  sample: FollowCameraSample,
  delta: number,
  options: FollowCameraOptions = {},
): number {
  // 状态/采样可能来自损坏的调试快照；非对象容器读取 yaw 会抛错。
  // 与非法帧间隔一致，保持当前朝向（无有效状态时回退 0）并跳过本帧跟随。
  const safeState: FollowCameraState = state && typeof state === "object" && !Array.isArray(state)
    ? state
    : { yaw: 0, ready: false };
  // 状态的 yaw 可能是损坏快照里的 getter，读取本身抛错；提前返回也不能中断跟随循环。
  const initialYaw = (): number => {
    try {
      return Number.isFinite(safeState.yaw) ? safeState.yaw : 0;
    } catch {
      return 0;
    }
  };
  if (!Number.isFinite(delta) || delta < 0) return angleDelta(0, initialYaw());
  if (!sample || typeof sample !== "object" || Array.isArray(sample)) return angleDelta(0, initialYaw());
  state = safeState;
  // 调参对象可能来自外部调用；非对象容器按空调参处理，逐字段守卫照常回退默认值。
  const source: FollowCameraOptions = options && typeof options === "object" ? options : {};
  // 调参可能来自损坏的调试快照；读取字段本身抛错时不能中断每帧相机跟随。
  const readOption = (key: keyof FollowCameraOptions): number | undefined => {
    try {
      const value: unknown = source[key];
      return typeof value === "number" ? value : undefined;
    } catch {
      return undefined;
    }
  };
  const requestedThreshold = readOption("teleportThreshold") ?? Math.PI / 2;
  const teleportThreshold = Number.isFinite(requestedThreshold) && requestedThreshold >= 0 ? requestedThreshold : Math.PI / 2;
  const requestedTimeConstant = readOption("yawTimeConstant") ?? 0.25;
  const yawTimeConstant = Number.isFinite(requestedTimeConstant) && requestedTimeConstant > 0 ? requestedTimeConstant : 0.25;
  const requestedRate = readOption("maxYawRate") ?? 8;
  const maxYawRate = Number.isFinite(requestedRate) && requestedRate > 0 ? requestedRate : 8;
  const safeStateYaw = Number.isFinite(state.yaw) ? state.yaw : 0;
  const safeSampleYaw = Number.isFinite(sample.yaw) ? sample.yaw : safeStateYaw;
  const normalizedYaw = angleDelta(0, safeStateYaw);
  const rawDelta = angleDelta(normalizedYaw, safeSampleYaw);
  let safeSpeed = 0;
  try {
    const rawSpeed = sample.speed;
    if (Number.isFinite(rawSpeed)) safeSpeed = Math.max(0, rawSpeed!);
  } catch {
    safeSpeed = 0;
  }
  let ignoreSpeedLag = false;
  try {
    ignoreSpeedLag = source.ignoreSpeedLag === true;
  } catch {
    ignoreSpeedLag = false;
  }
  // A faster car rotates the chase offset more quickly for the same target
  // error. Slow the heading follow very slightly at high speed so the wheel
  // does not translate every small guide correction into a visible whip.
  const effectiveTimeConstant = ignoreSpeedLag
    ? yawTimeConstant
    : yawTimeConstant * (1 + Math.min(0.3, Math.max(0, safeSpeed - 2) * 0.06));
  if (!state.ready || Math.abs(rawDelta) > teleportThreshold) {
    state.yaw = angleDelta(0, safeSampleYaw);
    state.ready = true;
    return state.yaw;
  }
  const smoothed = rawDelta * smoothFactor(delta, effectiveTimeConstant);
  const capped = clamp(smoothed, -maxYawRate * delta, maxYawRate * delta);
  state.yaw = angleDelta(0, normalizedYaw + capped);
  return state.yaw;
}
