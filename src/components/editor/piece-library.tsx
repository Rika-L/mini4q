"use client";

import { Ellipsis } from "lucide-react";
import { useMemo, useState } from "react";
import { getCatalog, getQuickPieces } from "@/core/catalog";
import { getPieceDef } from "@/core/catalog";
import type { PieceDef } from "@/core/model/types";
import { categoryLabel, heightLabel, pairingHint, rollLabel, sizeLabel } from "@/lib/piece-format";
import { Button } from "@/components/ui/button";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer";
import { useEditorStore } from "@/state/editor-store";
import { PieceGlyph } from "./piece-glyph";

/**
 * 模块库：手机端是横向滚动的快捷栏加「更多」底部抽屉，桌面端是固定在右侧的完整列表。
 * 点击模块后接到赛道上：有选中模块时插在它后面，否则追加到末尾。
 */

/** 模块库的分类顺序 */
const CATEGORY_ORDER: PieceDef["category"][] = ["straight", "corner", "challenge"];

/** 模块按钮的提示文字 */
function describe(def: PieceDef): string {
  const parts = [`${sizeLabel(def)}，圈长 ${def.lapLength.toFixed(2)} m`, heightLabel(def)];
  const roll = rollLabel(def);
  if (roll) parts.push(roll);
  if (def.source === "estimate") parts.push("尺寸为估算值，待校准");
  const hint = pairingHint(def);
  if (hint) parts.push(hint);
  return parts.join(" · ");
}

function PieceButton({ def, onPick, className }: { def: PieceDef; onPick: (def: PieceDef) => void; className?: string }) {
  return (
    <Button
      variant="outline"
      size="sm"
      className={`h-auto flex-col gap-0.5 px-1 py-1.5 ${className ?? ""}`}
      title={describe(def)}
      aria-label={`添加${def.name}`}
      onClick={() => onPick(def)}
    >
      <PieceGlyph def={def} />
      <span className="truncate text-[10px] leading-tight">{def.name}</span>
    </Button>
  );
}

/** 按类别分组的完整模块列表 */
export function PieceGrid({ onPick }: { onPick: (def: PieceDef) => void }) {
  const groups = useMemo(() => {
    const catalog = getCatalog(5);
    return CATEGORY_ORDER.map((category) => ({
      category,
      label: categoryLabel(category),
      pieces: catalog.filter((def) => def.category === category),
    })).filter((group) => group.pieces.length > 0);
  }, []);

  return (
    <div className="flex flex-col gap-3">
      {groups.map((group) => (
        <section key={group.category} aria-label={group.label}>
          <h3 className="mb-1 text-[10px] font-medium tracking-wide text-muted-foreground">{group.label}</h3>
          <div className="grid grid-cols-3 gap-1">
            {group.pieces.map((def) => (
              <PieceButton key={def.id} def={def} onPick={onPick} />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

/** 手机端的快捷栏：常用模块横向滚动，末尾是「更多」 */
export function QuickBar() {
  const addPiece = useEditorStore((state) => state.addPiece);
  const [open, setOpen] = useState(false);
  const pick = (def: PieceDef) => {
    addPiece(def.id);
    setOpen(false);
  };

  return (
    <div className="flex items-stretch gap-2 border-b px-3 py-2">
      <div className="flex min-w-0 flex-1 gap-2 overflow-x-auto">
        {getQuickPieces(5).map((def) => (
          <PieceButton key={def.id} def={def} onPick={pick} className="w-[4.5rem] shrink-0" />
        ))}
      </div>
      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerTrigger
          render={
            <Button variant="secondary" size="sm" className="w-[4.5rem] shrink-0 flex-col gap-1" aria-label="更多模块" />
          }
        >
          <Ellipsis className="size-5" />
          <span className="text-xs leading-tight">更多</span>
        </DrawerTrigger>
        <DrawerContent>
          <DrawerHeader className="pb-2 text-left">
            <DrawerTitle>全部模块</DrawerTitle>
            <DrawerDescription className="sr-only">按类别列出所有五轨模块，点击添加到赛道</DrawerDescription>
          </DrawerHeader>
          <div className="max-h-[70dvh] overflow-y-auto px-4 pb-[env(safe-area-inset-bottom)]">
            <PieceGrid onPick={pick} />
          </div>
        </DrawerContent>
      </Drawer>
    </div>
  );
}

/** 桌面端的模块面板 */
export function PiecePanel() {
  const addPiece = useEditorStore((state) => state.addPiece);
  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-2 py-2">
      <PieceGrid onPick={(def) => addPiece(def.id)} />
    </div>
  );
}

/** 当前选中的模块定义，供属性面板使用 */
export function useSelectedDef(): PieceDef | undefined {
  const selectedUid = useEditorStore((state) => state.selectedUid);
  const track = useEditorStore((state) => state.track);
  return useMemo(() => {
    const piece = track.pieces.find((p) => p.uid === selectedUid);
    return piece ? getPieceDef(piece.defId) : undefined;
  }, [selectedUid, track]);
}
