/**
 * 离开当前赛道（新建 / 载入 / 复制）前是否需要确认丢弃修改。
 *
 * 两处入口（顶栏「新建」、已保存赛道列表「载入/复制」）共用同一判据，避免
 * 一边加了确认另一边忘了改、行为漂移。空赛道（刚打开、还没加模块）即使
 * 与快照引用不同也没有可丢失的内容，不打扰用户。只要还有模块，改名或
 * 修改单个模块都属于真实编辑，同样需要确认，不能按模块数量豁免。
 */
export function needsDiscardConfirmation(dirty: boolean, pieceCount: number, sameTrack = false): boolean {
  // 载入当前已打开的赛道是空操作（调用方会直接关闭抽屉，不清空撤销历史/选区），
  // 不会丢弃任何编辑，因此无需打断用户确认。
  if (sameTrack) return false;
  // 模块计数可能来自损坏的赛道容器；未知或负数数量不能当作空赛道，避免载入/新建静默丢弃未保存编辑。
  if (!Number.isFinite(pieceCount) || pieceCount < 0) return dirty;
  return dirty && pieceCount > 0;
}
