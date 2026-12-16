const PAIR_STRIDE = 0x100000000;
const MAX_SAFE_PAIR_INDEX = Math.floor(Number.MAX_SAFE_INTEGER / PAIR_STRIDE);

function assertPairIndex(value: number): void {
  if (!isPairIndex(value)) {
    throw new RangeError("模块下标超出可精确编码的范围");
  }
}

/** 判断下标能否被模块对编码精确表示，供校验净化与编码路径共用同一口径。 */
export function isPairIndex(value: number): boolean {
  return Number.isInteger(value) && value >= 0 && value <= MAX_SAFE_PAIR_INDEX;
}

/** 把两个模块下标编码为一个整数键，供布局与校验共用；32 位下标可直接无损编码。 */
export function encodePair(a: number, b: number): number {
  assertPairIndex(a);
  assertPairIndex(b);
  return a * PAIR_STRIDE + b;
}

/** decodePair 是 encodePair 的逆运算，用于从编码键还原模块对。 */
export function decodePair(key: number): [number, number] {
  if (!Number.isSafeInteger(key) || key < 0) {
    throw new RangeError("模块对编码键不是可精确解码的非负整数");
  }
  return [Math.floor(key / PAIR_STRIDE), key % PAIR_STRIDE];
}
