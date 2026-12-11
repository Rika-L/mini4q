"use client";

import { Ellipsis, Search } from "lucide-react";
import { useMemo, useState } from "react";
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

/**
 * 零件库：桌面端为固定右栏，手机端为横向快捷栏 + 底部抽屉。
 * 默认展示「常用」并支持搜索/分类切换，避免一次性铺开 40+ 按钮。
 * 点击零件接到赛道末端：有选中时插在它后面，否则追加到末尾。
 */

type CategoryKey = "quick" | "straight" | "corner" | "challenge";

const CATEGORY_TABS: { key: CategoryKey; label: string }[] = [
  { key: "quick", label: "常用" },
  { key: "straight", label: "直道" },
  { key: "corner", label: "弯道" },
  { key: "challenge", label: "难点" },
];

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

/** 零件库主体：搜索 + 分类 Tab + 紧凑网格 */
export function PieceGrid({ onPick }: { onPick: (def: PieceDef) => void }) {
  const [category, setCategory] = useState<CategoryKey>("quick");
  const [query, setQuery] = useState("");
  const catalog = useMemo(() => getCatalog(5), []);
  const quickIds = useMemo(() => new Set(getQuickPieces(5).map((def) => def.id)), []);

  const groups = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase();
    const pieces = catalog.filter((def) => {
      if (category === "quick" && !quickIds.has(def.id)) return false;
      if (category !== "quick" && def.category !== category) return false;
      if (!normalized) return true;
      return `${def.name} ${def.id} ${categoryLabel(def.category)} ${heightLabel(def)}`.toLocaleLowerCase().includes(normalized);
    });
    if (category === "quick") return [{ key: "quick", label: "常用零件", pieces }];
    return [{ key: category, label: categoryLabel(category as PieceDef["category"]), pieces }];
  }, [catalog, category, query, quickIds]);

  return (
    <div className="flex min-h-0 flex-col gap-2">
      <label className="relative block">
        <Search className="pointer-events-none absolute left-2 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="搜索零件名称或类型"
          aria-label="搜索零件"
          className="h-8 w-full rounded-md border bg-background pl-7 pr-2 text-xs outline-none placeholder:text-muted-foreground focus:border-ring focus:ring-2 focus:ring-ring/40"
        />
      </label>
      <div role="tablist" aria-label="零件分类" className="flex flex-wrap gap-1">
        {CATEGORY_TABS.map((tab) => (
          <button
            key={tab.key}
            type="button"
            role="tab"
            aria-selected={category === tab.key}
            onClick={() => setCategory(tab.key)}
            className={`h-7 rounded-md px-2 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${category === tab.key ? "bg-foreground text-background" : "bg-muted text-muted-foreground hover:bg-muted/70 hover:text-foreground"}`}
          >
            {tab.label}
          </button>
        ))}
      </div>
      {groups.map((group) => (
        <section key={group.key} aria-label={group.label}>
          <h3 className="mb-1 text-[10px] font-medium tracking-wide text-muted-foreground">
            {group.label} · {group.pieces.length}
          </h3>
          {group.pieces.length === 0 ? (
            <p className="rounded-md border border-dashed px-2 py-4 text-center text-[11px] text-muted-foreground">没有匹配的零件，换个关键词试试</p>
          ) : (
            <div className="grid grid-cols-3 gap-1">
              {group.pieces.map((def) => (
                <PieceButton key={def.id} def={def} onPick={onPick} />
              ))}
            </div>
          )}
        </section>
      ))}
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
    <div className="flex items-stretch gap-2 border-b px-3 py-2">
      <div className="flex min-w-0 flex-1 gap-2 overflow-x-auto">
        {getQuickPieces(5).map((def) => (
          <PieceButton key={def.id} def={def} onPick={pick} className="w-[4.5rem] shrink-0" />
        ))}
      </div>
      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerTrigger
          render={
            <Button variant="secondary" size="sm" className="w-[4.5rem] shrink-0 flex-col gap-1" aria-label="更多零件" />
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
          <div className="max-h-[70dvh] overflow-y-auto px-4 pb-[env(safe-area-inset-bottom)]">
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