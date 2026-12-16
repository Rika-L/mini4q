/**
 * 把“跳到编号”输入框的用户可见 1 基编号转换成 0 基下标。
 * 空输入不能当成 0 号，否则 Number("") - 1 会意外跳到第一块。
 */
export function parsePieceJumpIndex(draft: string, pieceCount: number): number | null {
  const trimmed = typeof draft === "string" ? draft.trim() : "";
  if (!trimmed || !/^\d+$/.test(trimmed)) return null;
  if (!Number.isFinite(pieceCount) || pieceCount <= 0) return null;
  const safePieceCount = Math.floor(pieceCount);
  if (safePieceCount <= 0) return null;
  const index = Number(trimmed) - 1;
  return index >= 0 && index < safePieceCount ? index : null;
}
