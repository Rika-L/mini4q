/** 角度换算与二维向量运算。角度对外一律用「度」，逆时针为正 */

export const DEG_TO_RAD = Math.PI / 180;

export function degToRad(deg: number): number {
  return Number.isFinite(deg) ? deg * DEG_TO_RAD : 0;
}

export function radToDeg(rad: number): number {
  return Number.isFinite(rad) ? rad / DEG_TO_RAD : 0;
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
  // 坐标或朝向非有限时，三角结果会变成 NaN；按零向量处理，保持结果有限。
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(headingDeg)) return [0, 0];
  const radians = degToRad(headingDeg);
  const c = Math.cos(radians);
  const s = Math.sin(radians);
  const scale = Math.max(Math.abs(x), Math.abs(y), 1);
  const nx = x / scale;
  const ny = y / scale;
  const clamp = (value: number) => {
    if (Number.isFinite(value)) {
      const result = value * scale;
      if (Number.isFinite(result)) return result;
      if (value > 0) return Number.MAX_VALUE;
      if (value < 0) return -Number.MAX_VALUE;
      return 0;
    }
    if (value > 0) return Number.MAX_VALUE;
    if (value < 0) return -Number.MAX_VALUE;
    return 0;
  };
  return [clamp(nx * c - ny * s), clamp(nx * s + ny * c)];
}

export function distance(ax: number, ay: number, bx: number, by: number): number {
  // 非有限坐标无法算出可靠距离；返回无穷远，避免被误判成端口接上或路径重叠。
  if (!Number.isFinite(ax) || !Number.isFinite(ay) || !Number.isFinite(bx) || !Number.isFinite(by)) {
    return Number.POSITIVE_INFINITY;
  }
  return Math.hypot(bx - ax, by - ay);
}
