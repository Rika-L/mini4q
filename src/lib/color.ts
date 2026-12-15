const HEX_DIGITS = "0123456789abcdef";

/** 把 0～255 的分量转成两位十六进制，避免 Math.round + padStart 的分配。 */
export function byteToHex(value: number): string {
  // NaN/Infinity 经 Math.round 后仍是非法数值，位运算会变成 0 之外的怪值或拼出 "NaN"；
  // 与 hexToRgb 的非法输入回退保持一致，统一作为 0 处理。
  if (!Number.isFinite(value)) return "00";
  const byte = Math.max(0, Math.min(255, Math.round(value)));
  return HEX_DIGITS[byte >> 4]! + HEX_DIGITS[byte & 15]!;
}

/** 解析 #rrggbb 十六进制颜色为 RGB 三元组。 */
export function hexToRgb(hex: string): [number, number, number] {
  // 颜色值可能来自导入的赛道 JSON；非字符串按非法颜色回退黑色，避免 .length/.charCodeAt 抛错。
  if (typeof hex !== "string" || hex.charCodeAt(0) !== 35) return [0, 0, 0];
  if (hex.length === 4) {
    const red = hexDigit(hex.charCodeAt(1));
    const green = hexDigit(hex.charCodeAt(2));
    const blue = hexDigit(hex.charCodeAt(3));
    if (red < 0 || green < 0 || blue < 0) return [0, 0, 0];
    return [(red << 4) | red, (green << 4) | green, (blue << 4) | blue];
  }
  if (hex.length !== 7) return [0, 0, 0];
  const red = hexDigit(hex.charCodeAt(1));
  const green = hexDigit(hex.charCodeAt(3));
  const blue = hexDigit(hex.charCodeAt(5));
  if (red < 0 || green < 0 || blue < 0) return [0, 0, 0];
  const lowerNibble = hexDigit(hex.charCodeAt(2));
  const greenNibble = hexDigit(hex.charCodeAt(4));
  const blueNibble = hexDigit(hex.charCodeAt(6));
  if (lowerNibble < 0 || greenNibble < 0 || blueNibble < 0) return [0, 0, 0];
  return [
    (red << 4) | lowerNibble,
    (green << 4) | greenNibble,
    (blue << 4) | blueNibble,
  ];
}

function hexDigit(code: number): number {
  if (code >= 48 && code <= 57) return code - 48;
  if (code >= 97 && code <= 102) return code - 87;
  if (code >= 65 && code <= 70) return code - 55;
  return -1;
}
