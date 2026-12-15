"use client";

import { Ellipsis, Search } from "lucide-react";
import { useMemo, useState } from "react";
import type { DragEvent } from "react";
import { getCatalog, getPieceDef, getQuickPieces } from "@/core/catalog";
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

const QUICK_PIECES = getQuickPieces(5);

/**
 * 零件库：桌面端为固定右栏，手机端为横向快捷栏 + 底部抽屉。
 * 默认按分类平铺展示全部零件，方便直接查找；搜索框作为辅助过滤。
 * 点击零件接到赛道末端：有选中时插在它后面，否则追加到末尾。
 * 也支持把零件拖到画布指定位置：落点写入自由位姿，可按 Alt/Shift/Ctrl/⌘ 选择插到命中模块前/后。
 */

/** 零件库分类顺序 */
const CATEGORY_ORDER: PieceDef["category"][] = ["straight", "corner", "challenge"];

/** 零件按钮的提示文案 */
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
  const onDragStart = (event: DragEvent<HTMLButtonElement>) => {
    event.dataTransfer.setData("application/x-mini4qu-piece", def.id);
    event.dataTransfer.effectAllowed = "copy";
  };
  return (
    <Button
      variant="outline"
      size="sm"
      className={`h-auto flex-col gap-0.5 px-1 py-1.5 ${className ?? ""}`}
      title={describe(def)}
      aria-label={`添加${def.name}`}
      onClick={() => onPick(def)}
      draggable
      onDragStart={onDragStart}
    >
      <PieceGlyph def={def} />
      <span className="truncate text-[10px] leading-tight">{def.name}</span>
    </Button>
  );
}

/** 按类别分组平铺的完整零件列表；搜索时只显示匹配项 */
export function PieceGrid({ onPick }: { onPick: (def: PieceDef) => void }) {
  const [query, setQuery] = useState("");
  const catalog = useMemo(() => getCatalog(5), []);
  const searchIndex = useMemo(
    () => new Map(catalog.map((def) => [def.id, `${def.name} ${def.id} ${heightLabel(def)}`.toLocaleLowerCase()])),
    [catalog],
  );

  const groups = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase();
    const byCategory = new Map<PieceDef["category"], PieceDef[]>();
    const catalogCount = catalog.length;
    for (let defIndex = 0; defIndex < catalogCount; defIndex++) {
      const def = catalog[defIndex]!;
      if (!normalized || searchIndex.get(def.id)!.includes(normalized)) {
        let bucket = byCategory.get(def.category);
        if (!bucket) byCategory.set(def.category, (bucket = []));
        bucket.push(def);
      }
    }
    const result: Array<{ category: PieceDef["category"]; label: string; pieces: PieceDef[] }> = [];
    for (let categoryIndex = 0; categoryIndex < CATEGORY_ORDER.length; categoryIndex++) {
      const category = CATEGORY_ORDER[categoryIndex]!;
      const pieces = byCategory.get(category);
      if (pieces?.length) result.push({ category, label: categoryLabel(category), pieces });
    }
    return result;
  }, [catalog, query, searchIndex]);
  const resultCount = groups.reduce((sum, group) => sum + group.pieces.length, 0);
  const firstMatch = groups[0]?.pieces[0];

  return (
    <div className="flex flex-col gap-3">
      <label className="relative block">
        <Search className="pointer-events-none absolute left-2 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Escape") setQuery("");
            else if (event.key === "Enter" && firstMatch) onPick(firstMatch);
          }}
          placeholder="搜索零件名称，回车添加"
          aria-label="搜索零件"
          className="h-8 w-full rounded-md border bg-background pl-7 pr-2 text-xs outline-none placeholder:text-muted-foreground focus:border-ring focus:ring-2 focus:ring-ring/40"
        />
      </label>
      {query.trim() && (
        <p className="text-[10px] text-muted-foreground" aria-live="polite">找到 {resultCount} 个零件</p>
      )}
      {groups.length === 0 ? (
        <p className="rounded-md border border-dashed px-2 py-4 text-center text-[11px] text-muted-foreground">没有匹配的零件，换个关键词试试</p>
      ) : (
        groups.map((group) => (
          <section key={group.category} aria-label={group.label}>
            <h3 className="mb-1 text-[10px] font-medium tracking-wide text-muted-foreground">{group.label}</h3>
            <div className="grid grid-cols-3 gap-1">
              {group.pieces.map((def) => (
                <PieceButton key={def.id} def={def} onPick={onPick} />
              ))}
            </div>
          </section>
        ))
      )}
    </div>
  );
}

/** 手机端的快捷栏：常用零件横向滚动，末尾是「更多」抽屉 */
export function QuickBar() {
  const addPiece = useEditorStore((state) => state.addPiece);
  const [open, setOpen] = useState(false);
  const pick = (def: PieceDef) => {
    addPiece(def.id);
    setOpen(false);
  };

  return (
    <div className="flex items-stretch gap-2 px-3 py-2">
      <div className="flex min-w-0 flex-1 gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {QUICK_PIECES.map((def) => (
          <PieceButton key={def.id} def={def} onPick={pick} className="w-[4.5rem] min-h-[3.5rem] shrink-0" />
        ))}
      </div>
      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerTrigger
          render={
            <Button variant="secondary" size="sm" className="w-[4.5rem] min-h-[3.5rem] shrink-0 flex-col gap-1" aria-label="更多零件" />
          }
        >
          <Ellipsis className="size-5" />
          <span className="text-xs leading-tight">更多</span>
        </DrawerTrigger>
        <DrawerContent>
          <DrawerHeader className="pb-2 text-left">
            <DrawerTitle>全部零件</DrawerTitle>
            <DrawerDescription className="sr-only">按分类列出所有五轨模块，点击添加到赛道</DrawerDescription>
          </DrawerHeader>
          <div className="max-h-[70dvh] overflow-y-auto px-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
            <PieceGrid onPick={pick} />
          </div>
        </DrawerContent>
      </Drawer>
    </div>
  );
}

/** 桌面端的零件面板 */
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
