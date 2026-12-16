/** 拖放提示文案必须和实际落件位置一致：没命中模块或数值非有限时不能说「插到这块」。 */
export function pieceDropLabel(hitIndex: number, before: boolean, pieceCount: number): string {
  const hasHit = Number.isFinite(hitIndex) && hitIndex >= 0;
  const hasPieces = Number.isFinite(pieceCount) && pieceCount > 0;
  if (hasHit) return before ? "插到这块之前" : "插到这块之后";
  if (before) return hasPieces ? "放到起点之前" : "放到赛道开头";
  return hasPieces ? "接到赛道末尾" : "放到赛道开头";
}
