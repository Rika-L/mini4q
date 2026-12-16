/**
 * 命令面板、零件库、图鉴与已保存赛道共用的搜索词归一化：
 * 空白与损坏输入按空查询处理，避免各面板各自漏掉类型守卫。
 */
export function normalizeSearchQuery(query: unknown): string {
  return typeof query === "string" ? query.trim().toLocaleLowerCase() : "";
}
