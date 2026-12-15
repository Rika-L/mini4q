const PAIR_STRIDE = 0x100000000;

/** 把两个模块下标编码为一个整数键，供布局与校验共用；32 位下标可直接无损编码。 */
export function encodePair(a: number, b: number): number {
  return a * PAIR_STRIDE + b;
}

/** decodePair 是 encodePair 的逆运算，用于从编码键还原模块对。 */
export function decodePair(key: number): [number, number] {
  return [Math.floor(key / PAIR_STRIDE), key % PAIR_STRIDE];
}
