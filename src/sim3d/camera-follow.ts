const TWO_PI = Math.PI * 2;

export function angleDelta(from: number, to: number): number {
  const raw = ((((to - from) % TWO_PI) + Math.PI * 3) % TWO_PI) - Math.PI;
  if (raw > Math.PI) return raw - TWO_PI;
  if (raw < -Math.PI) return raw + TWO_PI;
  return raw;
}

/** Exponential smoothing that is stable when the frame rate changes. */
export function smoothFactor(delta: number, timeConstant: number): number {
  if (timeConstant <= 0) return 1;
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
  const teleportThreshold = options.teleportThreshold ?? Math.PI / 2;
  const yawTimeConstant = options.yawTimeConstant ?? 0.25;
  const maxYawRate = options.maxYawRate ?? 8;
  const normalizedYaw = angleDelta(0, state.yaw);
  const rawDelta = angleDelta(normalizedYaw, sample.yaw);
  // A faster car rotates the chase offset more quickly for the same target
  // error. Slow the heading follow very slightly at high speed so the wheel
  // does not translate every small guide correction into a visible whip.
  const speed = Number.isFinite(sample.speed) ? Math.max(0, sample.speed!) : 0;
  const speedLag = 1 + Math.min(0.3, Math.max(0, speed - 2) * 0.06);
  const effectiveTimeConstant = yawTimeConstant * (options.ignoreSpeedLag ? 1 : speedLag);
  if (!state.ready || Math.abs(rawDelta) > teleportThreshold) {
    state.yaw = angleDelta(0, sample.yaw);
    state.ready = true;
    return state.yaw;
  }
  const smoothed = rawDelta * smoothFactor(delta, effectiveTimeConstant);
  const capped = clamp(smoothed, -maxYawRate * delta, maxYawRate * delta);
  state.yaw = angleDelta(0, normalizedYaw + capped);
  return state.yaw;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}
