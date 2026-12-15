/** 正序拼接 first 与逆序拼接 second，省去 second.slice().reverse() 的中间数组。 */
export function appendReversed<T>(first: readonly T[], second: readonly T[]): T[] {
  const result: T[] = new Array(first.length + second.length);
  for (let index = 0; index < first.length; index++) result[index] = first[index]!;
  for (let index = 0; index < second.length; index++) result[first.length + index] = second[second.length - 1 - index]!;
  return result;
}
