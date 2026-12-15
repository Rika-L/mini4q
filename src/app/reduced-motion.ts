/** 减少动态效果的媒体查询，首页动画与降级分支共用同一口径。 */
export const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

interface MatchMediaWindow {
  matchMedia?: (query: string) => { matches: boolean };
}

/**
 * 读取「用户要求减少动态」偏好。
 * 内嵌 WebView / 旧浏览器可能没有 matchMedia，检测过程也可能抛异常；
 * 此时按「未要求减少」处理，避免首页入场动画的 effect 直接崩溃。
 */
export function prefersReducedMotion(windowLike?: MatchMediaWindow): boolean {
  const target = windowLike ?? (typeof window !== "undefined" ? window : undefined);
  if (!target || typeof target.matchMedia !== "function") return false;
  try {
    return target.matchMedia(REDUCED_MOTION_QUERY).matches === true;
  } catch {
    return false;
  }
}
