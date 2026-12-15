/** 把数值钳制到 0～1，供颜色插值共用。 */
export function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

const HEX_DIGITS = "0123456789abcdef";

/** 把 0～255 的分量转成两位十六进制，避免 Math.round + padStart 的分配。 */
export function byteToHex(value: number): string {
  const byte = Math.max(0, Math.min(255, Math.round(value)));
  return HEX_DIGITS[byte >> 4]! + HEX_DIGITS[byte & 15]!;
}

/** 解析 #rrggbb 十六进制颜色为 RGB 三元组。 */
export function hexToRgb(hex: string): [number, number, number] {
  const value = Number.parseInt(hex.slice(1), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}
