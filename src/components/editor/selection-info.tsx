"use client";

import { useMemo, useRef, useState } from "react";
import { X } from "lucide-react";
import { isPortConnected, type TrackLayout } from "@/core/geom";
import { isTurningPath } from "@/core/model/types";
import { heightBandLabel, heightColor } from "@/render2d/height-color";
import { categoryLabel, heightLabel, lengthLabel, pairingHint, rollLabel, sizeLabel } from "@/lib/piece-format";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { turnModeOf, useEditorStore, TURN_MODES, TURN_MODE_LABELS, type TurnMode } from "@/state/editor-store";
import { clampPieceIndex } from "@/state/selection";

/**
 * 选中模块的信息卡片：名称、尺寸、高度、横坡、转角、摆放状态和数据来源。
 * 显示在画布左下角，点右上角的 × 或按 Esc 取消选中。
 */
export function SelectionInfo({ layout }: { layout: TrackLayout }) {
  const selectedUid = useEditorStore((state) => state.selectedUid);
  const selection = useEditorStore((state) => state.selection);
  const trackPieces = useEditorStore((state) => state.track.pieces);
  const clipboardCount = useEditorStore((state) => state.clipboard.length);
  const select = useEditorStore((state) => state.select);
  const setSelectedTurn = useEditorStore((state) => state.setSelectedTurn);
  const setTurnMode = useEditorStore((state) => state.setTurnMode);
  const toggleFlipSelected = useEditorStore((state) => state.toggleFlipSelected);
  const toggleReverseSelected = useEditorStore((state) => state.toggleReverseSelected);
  // 草稿连同所属 uid 一起存；切换模块时 uid 不匹配，草稿自动失效，无需 effect 同步。
  const [turnDraft, setTurnDraft] = useState<{ uid: string; value: string } | null>(null);
  const turnCancelled = useRef(false);
  const [batchTurnDraft, setBatchTurnDraft] = useState<string | null>(null);
  const [jumpDraft, setJumpDraft] = useState("");
  const piece = layout.pieces.find((p) => p.piece.uid === selectedUid);
  const selectedIndices = useMemo(() => {
    if (!selection) {
      const index = trackPieces.findIndex((candidate) => candidate.uid === selectedUid);
      return index >= 0 ? [index] : [];
    }
    const from = clampPieceIndex(Math.min(selection.anchor, selection.head), trackPieces.length);
    const to = clampPieceIndex(Math.max(selection.anchor, selection.head), trackPieces.length);
    const indices = Array.from({ length: to - from + 1 }, (_, offset) => from + offset);
    const extraIndices = selection.extra ?? [];
    for (let extraIndex = 0; extraIndex < extraIndices.length; extraIndex++) {
      const index = extraIndices[extraIndex]!;
      if (index < from || index > to) indices.push(index);
    }
    return [...new Set(indices)].filter((index) => index >= 0 && index < trackPieces.length).sort((a, b) => a - b);
  }, [selection, selectedUid, trackPieces]);
  const isMulti = selectedIndices.length > 1;
  if (!piece?.def && !isMulti) return null;
  if (isMulti) {
    const categories = new Map<string, number>();
    let challenges = 0;
    let maxHeight = 0;
    let totalLap = 0;
    for (let selectedIndex = 0; selectedIndex < selectedIndices.length; selectedIndex++) {
      const index = selectedIndices[selectedIndex]!;
      const selectedPiece = layout.pieces[index];
      if (!selectedPiece?.def) continue;
      const selectedDef = selectedPiece.def;
      const category = categoryLabel(selectedDef.category);
      categories.set(category, (categories.get(category) ?? 0) + 1);
      if (selectedDef.challenge) challenges += 1;
      totalLap += selectedDef.lapLength;
      if (selectedPiece.entry.z > maxHeight) maxHeight = selectedPiece.entry.z;
      const centerline = selectedPiece.samples.centerline;
      for (let sampleIndex = 0, sampleCount = centerline.length; sampleIndex < sampleCount; sampleIndex++) {
        const z = centerline[sampleIndex]!.z;
        if (z > maxHeight) maxHeight = z;
      }
    }
    return (
      <section
        aria-label="多选统计"
        className="pointer-events-none absolute bottom-3 left-3 z-10 w-[17rem] max-w-[calc(100%-1.5rem)] rounded-lg border bg-background/95 shadow-md backdrop-blur max-md:bottom-2 max-md:left-2 max-md:right-2 max-md:w-auto max-md:max-w-none"
      >
        <div className="flex items-start justify-between gap-2 border-b px-3 py-2">
          <div>
            <h2 className="text-sm font-semibold">已选 {selectedIndices.length} 块模块</h2>
            <p className="text-xs text-muted-foreground">Shift 连选 · Ctrl/⌘ 或 M 模式跳选 · Alt 框选移出</p>
          </div>
          <Button size="icon-xs" variant="ghost" className="pointer-events-auto -mr-1" aria-label="取消选中" onClick={() => select(null)}>
            <X className="size-3.5" />
          </Button>
        </div>
        <div className="px-3 py-2 text-xs">
          <div className="mb-2 flex items-center gap-2 rounded-md bg-muted px-2 py-1.5">
            <span className="h-3 w-5 shrink-0 rounded-sm border border-black/10" style={{ background: heightColor(maxHeight) }} />
            <span className="tabular-nums">最高 {Math.round(maxHeight)} mm</span>
            <span className="ml-auto shrink-0 text-muted-foreground">{heightBandLabel(maxHeight)}</span>
          </div>
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
            <dt className="text-muted-foreground">选区编号</dt>
            <dd className="truncate tabular-nums">{selectedIndices.map((index) => index + 1).join("、")}</dd>
            <dt className="text-muted-foreground">分类</dt>
            <dd className="truncate">{[...categories].map(([name, count]) => `${name}×${count}`).join(" · ")}</dd>
            <dt className="text-muted-foreground">圈长合计</dt>
            <dd className="tabular-nums">{totalLap.toFixed(2)} m</dd>
            <dt className="text-muted-foreground">难点</dt>
            <dd className="tabular-nums">{challenges} 块</dd>
          </dl>
          <div className="pointer-events-auto mt-2 grid grid-cols-3 gap-1.5 border-t pt-2">
            <Button size="xs" variant="outline" className="h-7 text-[11px]" title="复制选中模块 (Ctrl/⌘+D)" onClick={() => useEditorStore.getState().duplicateSelected()}>复制</Button>
            <Button size="xs" variant="outline" className="h-7 text-[11px]" title="复制到内部剪贴板 (Ctrl/⌘+C)" onClick={() => useEditorStore.getState().copySelection()}>拷贝</Button>
            <Button size="xs" variant="outline" className="h-7 text-[11px]" title="删除选中模块 (Del)" onClick={() => useEditorStore.getState().removeSelected()}>删除</Button>
          </div>
          <div className="pointer-events-auto mt-1.5 grid grid-cols-2 gap-1.5">
            <Button size="xs" variant="outline" className="h-7 text-[11px]" title="逆时针旋转 15° (E)" onClick={() => useEditorStore.getState().rotateSelected(15)}>逆时针 15°</Button>
            <Button size="xs" variant="outline" className="h-7 text-[11px]" title="顺时针旋转 15° (Q)" onClick={() => useEditorStore.getState().rotateSelected(-15)}>顺时针 15°</Button>
          </div>
          <label className="pointer-events-auto mt-2 flex items-center gap-2 border-t pt-2 text-[11px] text-muted-foreground">
            批量转角
            <input
              type="number"
              value={batchTurnDraft ?? ""}
              placeholder="统一设置"
              onChange={(event) => setBatchTurnDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  const value = Number(batchTurnDraft);
                  if (batchTurnDraft && Number.isFinite(value)) setSelectedTurn(value);
                  setBatchTurnDraft(null);
                  event.currentTarget.blur();
                }
                if (event.key === "Escape") setBatchTurnDraft(null);
              }}
              onBlur={() => setBatchTurnDraft(null)}
              aria-label="批量转角"
              className="h-7 min-w-0 flex-1 rounded-md border bg-background px-2 text-xs tabular-nums text-foreground outline-none focus:ring-2 focus:ring-ring/40"
            />
            <span>°</span>
          </label>
          <div className="pointer-events-auto mt-1.5 grid grid-cols-2 gap-1.5">
            <Button size="xs" variant="outline" className="h-7 text-[11px]" title="反选模块 (Ctrl/⌘+Shift+A)" onClick={() => useEditorStore.getState().invertSelection()}>反选</Button>
            <Button size="xs" variant="outline" className="h-7 text-[11px]" title="粘贴内部剪贴板 (Ctrl/⌘+V)" disabled={clipboardCount === 0} onClick={() => useEditorStore.getState().pasteClipboard()}>粘贴</Button>
          </div>
        </div>
      </section>
    );
  }
  if (!piece?.def) return null;
  const def = piece.def;
  const canReverse = def.height.kind === "profile" || def.height.kind === "slope";
  const isCorner = isTurningPath(def.path);
  const turnValue = turnDraft?.uid === selectedUid ? turnDraft.value : String(Math.round(piece.piece.turn));

  const maxZ = piece.samples.centerline.reduce((max, s) => Math.max(max, s.z), piece.entry.z);
  // 模块不分头尾：分别显示两端的连接状态，断点一眼可见
  const entryConnected = isPortConnected(layout.pieces, piece.index, "entry");
  const exitConnected = isPortConnected(layout.pieces, piece.index, "exit");
  const rows: { label: string; value: string }[] = [
    { label: "占地", value: sizeLabel(def) },
    { label: "中心线", value: lengthLabel(def) },
    { label: "圈长", value: `${def.lapLength.toFixed(2)} m` },
    { label: "高度特征", value: heightLabel(def) },
  ];
  const roll = rollLabel(def);
  if (roll) rows.push({ label: "横坡", value: roll });
  if (piece.piece.turn !== 0) rows.push({ label: "入口转角", value: `${piece.piece.turn}°` });
  if (isTurningPath(def.path)) rows.push({ label: "转向", value: TURN_MODE_LABELS[turnModeOf(piece.piece)] });
  // 弯道用转向三态，但用户仍可手动镜像；两者分开显示，避免镜像状态被转向信息吞掉
  if (piece.flip) rows.push({ label: "镜像", value: "已镜像" });
  rows.push({ label: "入口", value: entryConnected ? "已接到其他模块" : "悬空，未接到任何端口" });
  rows.push({ label: "出口", value: exitConnected ? "已接到其他模块" : "悬空，未接到任何端口" });
  rows.push({ label: "数据来源", value: def.source === "spec" ? "零件规范" : "估算，待校准" });

  const hint = pairingHint(def) ?? def.note ?? null;

  return (
    <section
      aria-label="选中模块的信息"
      className="pointer-events-none absolute bottom-3 left-3 z-10 w-[17rem] max-w-[calc(100%-1.5rem)] rounded-lg border bg-background/95 shadow-md backdrop-blur max-md:bottom-2 max-md:left-2 max-md:right-2 max-md:w-auto max-md:max-w-none"
    >
      <div className="flex items-start justify-between gap-2 border-b px-3 py-2">
        <div className="min-w-0">
          <h2 className="truncate text-sm font-semibold">
            <span className="mr-1.5 text-muted-foreground">第 {piece.index + 1} 个</span>
            {def.name}
          </h2>
          <p className="text-xs text-muted-foreground">
            {categoryLabel(def.category)}
            {def.challenge ? " · 难点" : ""}
          </p>
        </div>
        <Button size="icon-xs" variant="ghost" className="pointer-events-auto -mr-1" aria-label="取消选中" onClick={() => select(null)}>
          <X className="size-3.5" />
        </Button>
      </div>

      <div className="px-3 py-2">
        <div className="mb-2 flex items-center gap-2 rounded-md bg-muted px-2 py-1.5 text-xs">
          <span className="h-3 w-5 shrink-0 rounded-sm border border-black/10" style={{ background: heightColor(maxZ) }} />
          <span className="tabular-nums">
            入口 {Math.round(piece.entry.z)} mm → 出口 {Math.round(piece.exit.z)} mm，最高 {Math.round(maxZ)} mm
          </span>
          <span className="ml-auto shrink-0 text-muted-foreground">{heightBandLabel(maxZ)}</span>
        </div>
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
          {rows.map((row) => (
            <div key={row.label} className="contents">
              <dt className="text-muted-foreground">{row.label}</dt>
              <dd className={(row.label === "入口" && !entryConnected) || (row.label === "出口" && !exitConnected) ? "font-medium text-amber-600" : undefined}>{row.value}</dd>
            </div>
          ))}
        </dl>
        <label className="pointer-events-auto mt-2 flex items-center gap-2 text-[11px] text-muted-foreground">
          跳到编号
          <input
            type="number"
            min={1}
            max={trackPieces.length}
            value={jumpDraft}
            onChange={(event) => setJumpDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== "Enter") return;
              const target = Number(jumpDraft) - 1;
              if (Number.isInteger(target) && target >= 0 && target < trackPieces.length) {
                useEditorStore.getState().focusPiece(target);
                setJumpDraft("");
                event.currentTarget.blur();
              }
            }}
            placeholder={`1–${trackPieces.length}`}
            aria-label="按编号跳转并聚焦模块"
            className="h-7 w-20 rounded-md border bg-background px-2 text-xs tabular-nums text-foreground outline-none focus:border-ring focus:ring-2 focus:ring-ring/40"
          />
        </label>
        {hint && <p className="mt-2 border-t pt-2 text-xs leading-relaxed text-muted-foreground">{hint}</p>}
        <div className="pointer-events-auto mt-2 grid grid-cols-2 gap-1.5 border-t pt-2">
          <label className="col-span-2 flex items-center gap-2 text-[11px] text-muted-foreground">
            转角
            <input
              type="number"
              value={turnValue}
              onChange={(event) => {
                turnCancelled.current = false;
                setTurnDraft({ uid: selectedUid!, value: event.target.value });
              }}
              onBlur={() => {
                if (turnCancelled.current) {
                  turnCancelled.current = false;
                  setTurnDraft(null);
                  return;
                }
                const value = Number(turnValue);
                if (Number.isFinite(value)) setSelectedTurn(value);
                setTurnDraft(null);
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter") event.currentTarget.blur();
                if (event.key === "Escape") {
                  turnCancelled.current = true;
                  event.currentTarget.blur();
                }
              }}
              aria-label="精确转角"
              className="h-7 min-w-0 flex-1 rounded-md border bg-background px-2 text-xs tabular-nums text-foreground outline-none focus:ring-2 focus:ring-ring/40"
            />
            <span>°</span>
          </label>
          {isCorner && (
            <Select value={turnModeOf(piece.piece)} onValueChange={(value) => { if (value) setTurnMode(value as TurnMode); }}>
              <SelectTrigger size="sm" className="h-7 text-[11px]" aria-label="弯道转向">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {TURN_MODES.map((mode) => (
                  <SelectItem key={mode} value={mode} className="text-xs">{TURN_MODE_LABELS[mode]}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          <Button size="xs" variant="outline" className="h-7 text-[11px]" aria-label="左右镜像" title="左右镜像选中模块 (F)" onClick={toggleFlipSelected}>镜像</Button>
          <Button size="xs" variant="outline" className="h-7 text-[11px]" aria-label={piece.piece.reverse ? "取消反接" : "反接"} title={piece.piece.reverse ? "取消反接选中模块 (R)" : "反接选中模块 (R)"} disabled={!canReverse} onClick={toggleReverseSelected}>
            {piece.piece.reverse ? "取消反接" : "反接"}
          </Button>
          <Button size="xs" variant="outline" className="h-7 text-[11px]" aria-label="聚焦选中模块" title="聚焦选中模块 (F2)" onClick={() => useEditorStore.getState().focusSelection()}>聚焦</Button>
          <Button size="xs" variant="outline" className="h-7 text-[11px]" aria-label="复制选中模块" title="复制选中模块 (Ctrl/⌘+D)" onClick={() => useEditorStore.getState().duplicateSelected()}>复制</Button>
          <Button size="xs" variant="outline" className="h-7 text-[11px]" aria-label="拷贝到剪贴板" title="复制到内部剪贴板 (Ctrl/⌘+C)" onClick={() => useEditorStore.getState().copySelection()}>拷贝</Button>
          <Button size="xs" variant="outline" className="h-7 text-[11px]" aria-label="粘贴剪贴板" title="粘贴内部剪贴板 (Ctrl/⌘+V)" disabled={clipboardCount === 0} onClick={() => useEditorStore.getState().pasteClipboard()}>粘贴</Button>
          <Button size="xs" variant="outline" className="h-7 text-[11px]" aria-label="删除选中模块" title="删除选中模块 (Del)" onClick={() => useEditorStore.getState().removeSelected()}>删除</Button>
          <Button size="xs" variant="outline" className="h-7 text-[11px]" aria-label="逆时针旋转 15°" title="逆时针旋转 15° (E)" onClick={() => useEditorStore.getState().rotateSelected(15)}>逆时针 15°</Button>
          <Button size="xs" variant="outline" className="h-7 text-[11px]" aria-label="顺时针旋转 15°" title="顺时针旋转 15° (Q)" onClick={() => useEditorStore.getState().rotateSelected(-15)}>顺时针 15°</Button>
        </div>
        <p className="mt-2 text-[10px] leading-relaxed text-muted-foreground">
          <span className="max-md:hidden">Shift+点击连选 · Ctrl/⌘+点击跳选 · Shift 框选加入 / Alt 框选移出</span>
          <span className="md:hidden">点工具栏箭头按钮或按 M 开启多选，可跳选与框选；双指缩放画布</span>
        </p>
      </div>
    </section>
  );
}
