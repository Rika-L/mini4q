import type { Track } from "@/core/model/types";
import type { Selection } from "./editor-store";

/** 把任意数值钳制成给定长度内的合法整数下标，非法值回退到 0。 */
export function clampPieceIndex(value: number, length: number): number {
  if (!Number.isFinite(value) || length <= 0) return 0;
  return Math.max(0, Math.min(length - 1, Math.round(value)));
}

/** 多选时除主选中以外的 uid；连续区间与额外点一次性去重。 */
export function extraSelectedUids(selection: Selection | null, pieces: Track["pieces"], selectedUid: string | null): string[] {
  if (!selection) return [];
  // 选区端点来自键盘/指针与持久化状态；非整数或越界时钳到合法范围，
  // 否则下面的闭区间循环会读取 pieces 之外的 undefined 并在 .uid 处抛错。
  const clamp = (value: number) => Number.isFinite(value)
    ? Math.min(pieces.length - 1, Math.max(0, Math.floor(value)))
    : -1;
  const from = clamp(selection.anchor);
  const to = clamp(selection.head);
  const seen = new Set<number>();
  for (let index = from; index <= to && index < pieces.length; index++) seen.add(index);
  const extraIndices = selection.extra ?? [];
  for (let indexPosition = 0; indexPosition < extraIndices.length; indexPosition++) {
    const index = extraIndices[indexPosition]!;
    // extra 也可能来自持久化状态；非整数或越界下标会在下面读取 pieces 之外的
    // undefined 并在 .uid 处抛错，必须连同连续区间端点一起做范围校验。
    if (Number.isInteger(index) && index >= 0 && index < pieces.length) seen.add(index);
  }
  const result: string[] = [];
  for (const index of seen) {
    if (index < 0 || index >= pieces.length) continue;
    const uid = pieces[index]!.uid;
    if (uid !== selectedUid) result.push(uid);
  }
  return result;
}
