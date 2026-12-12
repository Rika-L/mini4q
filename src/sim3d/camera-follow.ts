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
}

export interface FollowCameraOptions {
  /** Ignore a jump larger than this and snap the camera to the new heading. */
  teleportThreshold?: number;
  /** Seconds for the camera heading to catch up with the car. */
  yawTimeConstant?: number;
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
  const normalizedYaw = angleDelta(0, state.yaw);
  const rawDelta = angleDelta(normalizedYaw, sample.yaw);
  if (!state.ready || Math.abs(rawDelta) > teleportThreshold) {
    state.yaw = angleDelta(0, sample.yaw);
    state.ready = true;
    return state.yaw;
  }
  state.yaw = angleDelta(0, normalizedYaw + rawDelta * smoothFactor(delta, yawTimeConstant));
  return state.yaw;
}
