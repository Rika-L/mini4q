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
  // 选区来自持久化/导入状态；损坏的锚点或离散集合不能让编辑操作在读取 length/下标时抛错。
  if (typeof selection !== "object") return [];
  if (!Array.isArray(pieces)) return [];
  // 选区端点来自键盘/指针与持久化状态；与 store 的 selectedIndices 共用 clampPieceIndex
  // 的四舍五入与越界钳制规则，避免高亮集合与编辑集合错位。
  // 非法端点保持 -1，下面的闭区间循环自然为空。
  const clamp = (value: number) => Number.isFinite(value)
    ? clampPieceIndex(value, pieces.length)
    : -1;
  // 选区端点没有方向语义：store 的 selectedIndices/selectedIndicesOf 都按 min/max 处理，
  // 这里也必须一致，否则 anchor>head 的反向区间会一个都不选，导致高亮与编辑不同步。
  const anchor = clamp(selection.anchor);
  const head = clamp(selection.head);
  const from = Math.min(anchor, head);
  const to = Math.max(anchor, head);
  const seen = new Set<number>();
  for (let index = from; index <= to && index < pieces.length; index++) seen.add(index);
  const extraIndices = Array.isArray(selection.extra) ? selection.extra : [];
  for (let indexPosition = 0; indexPosition < extraIndices.length; indexPosition++) {
    const index = extraIndices[indexPosition]!;
    // extra 也可能来自持久化状态；非整数或越界下标会在下面读取 pieces 之外的
    // undefined 并在 .uid 处抛错，必须连同连续区间端点一起做范围校验。
    if (Number.isInteger(index) && index >= 0 && index < pieces.length) seen.add(index);
  }
  const result: string[] = [];
  for (const index of seen) {
    if (index < 0 || index >= pieces.length) continue;
    const piece = pieces[index];
    // 模块项可能来自未净化的草稿/导入数据；空项或非对象条目没有可用 uid，
    // 直接读取 .uid 会中断画布与编辑器的选中高亮计算。
    if (!piece || typeof piece !== "object") continue;
    const uid = piece.uid;
    if (typeof uid !== "string" || !uid) continue;
    if (uid !== selectedUid) result.push(uid);
  }
  return result;
}
