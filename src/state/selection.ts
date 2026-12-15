import type { Track } from "@/core/model/types";
import type { Selection } from "./editor-store";

/** 多选时除主选中以外的 uid；连续区间与额外点一次性去重。 */
export function extraSelectedUids(selection: Selection | null, pieces: Track["pieces"], selectedUid: string | null): string[] {
  if (!selection) return [];
  const from = Math.min(selection.anchor, selection.head);
  const to = Math.max(selection.anchor, selection.head);
  const seen = new Set<number>();
  for (let index = from; index <= to; index++) seen.add(index);
  const extraIndices = selection.extra ?? [];
  for (let indexPosition = 0; indexPosition < extraIndices.length; indexPosition++) {
    const index = extraIndices[indexPosition]!;
    if (Number.isInteger(index)) seen.add(index);
  }
  const result: string[] = [];
  for (const index of seen) {
    if (index < 0 || index >= pieces.length) continue;
    const uid = pieces[index]!.uid;
    if (uid !== selectedUid) result.push(uid);
  }
  return result;
}
