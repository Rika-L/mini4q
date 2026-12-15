const PAIR_STRIDE = 65536;

/** 把两个模块下标编码为一个整数键，供布局与校验共用；下标约定不超过 65535。 */
export function encodePair(a: number, b: number): number {
  return a * PAIR_STRIDE + b;
}

/** decodePair 是 encodePair 的逆运算，用于从编码键还原模块对。 */
export function decodePair(key: number): [number, number] {
  return [Math.floor(key / PAIR_STRIDE), key % PAIR_STRIDE];
}
