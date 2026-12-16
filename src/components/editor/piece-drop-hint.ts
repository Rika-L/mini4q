/** 拖放提示文案必须和实际落件位置一致：没命中模块时不能说「插到这块」。 */
export function pieceDropLabel(hitIndex: number, before: boolean, pieceCount: number): string {
  if (hitIndex >= 0) return before ? "插到这块之前" : "插到这块之后";
  if (before) return pieceCount > 0 ? "放到起点之前" : "放到赛道开头";
  return pieceCount > 0 ? "接到赛道末尾" : "放到赛道开头";
}
