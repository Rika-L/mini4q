const TWO_PI = Math.PI * 2;

/** 两个角度之间的最短有向差值，落在 (-π, π]；非有限输入按 0 处理。 */
export function angleDelta(from: number, to: number): number {
  if (!Number.isFinite(from) || !Number.isFinite(to)) return 0;
  // 先各自取模再相减：极大有限值直接相减会溢出为 Infinity，
  // 使 % TWO_PI 得到 NaN 污染车身朝向与相机跟随。
  const fromWrapped = from % TWO_PI;
  const toWrapped = to % TWO_PI;
  const raw = ((((toWrapped - fromWrapped) % TWO_PI) + Math.PI * 3) % TWO_PI) - Math.PI;
  if (raw > Math.PI) return raw - TWO_PI;
  // -PI 与 +PI 表示同一半圈；区间约定为 (-PI, PI]，因此把下端点归一到 +PI。
  if (raw <= -Math.PI) return raw + TWO_PI;
  return raw;
}
