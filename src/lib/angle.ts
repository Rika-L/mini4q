const TWO_PI = Math.PI * 2;

/** 两个角度之间的最短有向差值，落在 (-π, π]；非有限输入按 0 处理。 */
export function angleDelta(from: number, to: number): number {
  if (!Number.isFinite(from) || !Number.isFinite(to)) return 0;
  const raw = ((((to - from) % TWO_PI) + Math.PI * 3) % TWO_PI) - Math.PI;
  if (raw > Math.PI) return raw - TWO_PI;
  if (raw < -Math.PI) return raw + TWO_PI;
  return raw;
}
