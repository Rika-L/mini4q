/** 角度换算与二维向量运算。角度对外一律用「度」，逆时针为正 */

export const DEG_TO_RAD = Math.PI / 180;

export function degToRad(deg: number): number {
  return deg * DEG_TO_RAD;
}

export function radToDeg(rad: number): number {
  return rad / DEG_TO_RAD;
}

/** 把角度归一到 (-180, 180] */
export function normalizeAngle(deg: number): number {
  if (!Number.isFinite(deg)) return 0;
  let a = deg % 360;
  if (a > 180) a -= 360;
  if (a <= -180) a += 360;
  // -360 % 360 === -0；-0 与 0 在 Object.is 下不相等，会污染比较与序列化结果
  return a === 0 ? 0 : a;
}

/** 把局部坐标按朝向旋转到世界坐标 */
export function rotate(x: number, y: number, headingDeg: number): [number, number] {
  const radians = degToRad(headingDeg);
  const c = Math.cos(radians);
  const s = Math.sin(radians);
  return [x * c - y * s, x * s + y * c];
}

export function distance(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(bx - ax, by - ay);
}
