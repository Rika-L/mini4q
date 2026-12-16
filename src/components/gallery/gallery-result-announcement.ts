/** 图鉴筛选结果的无障碍播报；异常计数回退为 0，避免读出 NaN/Infinity。 */
export function galleryResultAnnouncement(shown: number, total: number): string {
  const safe = (value: number): number => Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
  const safeTotal = safe(total);
  const safeShown = Math.min(safe(shown), safeTotal);
  const base = `显示 ${safeShown} / ${safeTotal} 个零件`;
  return safeShown === 0 ? `${base}，没有匹配的零件` : base;
}
