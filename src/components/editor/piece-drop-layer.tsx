"use client";

import { useCallback, useRef, type DragEvent, type ReactNode } from "react";
import { screenToWorld } from "@/render2d/camera";
import { pickVisualPiece } from "@/render2d/visual-pick";
import { buildLayout } from "@/core/geom";
import { trackWithDrag, useEditorStore } from "@/state/editor-store";
import { pieceDropLabel } from "./piece-drop-hint";

interface DropHint {
  x: number;
  y: number;
  before: boolean;
  label: string;
}

/** 拖放提示的虚线样式跨次绘制复用，避免每次 dragover 分配。 */
const DROP_HINT_DASH = [6, 4];
const NO_DASH: number[] = [];

/** 画布拖放层：用 DOM 叠加层处理零件库拖拽，避免改动 2D 画布的高频绘制路径。 */
export function PieceDropLayer({ children }: { children: ReactNode }) {
  const hintRef = useRef<DropHint | null>(null);
  const hintCanvasRef = useRef<HTMLCanvasElement>(null);

  const drawHint = useCallback(() => {
    const canvas = hintCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const width = Math.round(rect.width * dpr);
    const height = Math.round(rect.height * dpr);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, rect.width, rect.height);
    const hint = hintRef.current;
    if (!hint) return;
    ctx.save();
    ctx.strokeStyle = hint.before ? "#2563eb" : "#16a34a";
    ctx.lineWidth = 2;
    ctx.setLineDash(DROP_HINT_DASH);
    ctx.beginPath();
    ctx.moveTo(hint.x - 9, hint.y);
    ctx.lineTo(hint.x + 9, hint.y);
    ctx.moveTo(hint.x, hint.y - 9);
    ctx.lineTo(hint.x, hint.y + 9);
    ctx.stroke();
    const label = hint.label;
    ctx.setLineDash(NO_DASH);
    ctx.font = "12px ui-sans-serif, system-ui, sans-serif";
    const textWidth = ctx.measureText(label).width;
    const labelX = Math.min(rect.width - textWidth - 14, Math.max(6, hint.x + 12));
    const labelY = Math.max(18, hint.y - 12);
    ctx.fillStyle = hint.before ? "#2563eb" : "#16a34a";
    ctx.beginPath();
    ctx.roundRect(labelX - 4, labelY - 13, textWidth + 8, 18, 4);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.fillText(label, labelX, labelY);
    ctx.restore();
  }, []);

  const setHint = useCallback((hint: DropHint | null) => {
    hintRef.current = hint;
    drawHint();
  }, [drawHint]);

  const dropPoint = useCallback((event: DragEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const local = { x: event.clientX - rect.left, y: event.clientY - rect.top };
    const { camera, viewport, track, drag } = useEditorStore.getState();
    const world = screenToWorld(camera, local, viewport);
    const layout = buildLayout(trackWithDrag(track, drag));
    const uid = pickVisualPiece(layout, world);
    // 赛道模块容器可能来自损坏的导入/持久化数据；拖过画布时直接读 length/findIndex
    // 会抛 TypeError，拖放提示还没画出来就中断了整个拖放层。
    const pieces = track && Array.isArray(track.pieces) ? track.pieces : [];
    const hitIndex = uid ? pieces.findIndex((piece) => piece.uid === uid) : -1;
    const before = event.altKey || event.shiftKey || event.ctrlKey || event.metaKey;
    const index = hitIndex >= 0 ? hitIndex : before ? -1 : pieces.length - 1;
    const label = pieceDropLabel(hitIndex, before, pieces.length);
    return { world, index, before, hint: { x: local.x, y: local.y, before, label } };
  }, []);

  const onDragOver = useCallback((event: DragEvent<HTMLDivElement>) => {
    const types = Array.from(event.dataTransfer.types ?? []);
    if (!types.includes("application/x-mini4qu-piece")) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
    setHint(dropPoint(event).hint);
  }, [dropPoint, setHint]);

  const onDragLeave = useCallback((event: DragEvent<HTMLDivElement>) => {
    // 拖过子节点时也会触发父层的 dragleave；只有指针真正离开容器才清提示。
    const next = event.relatedTarget as Node | null;
    if (next && event.currentTarget.contains(next)) return;
    setHint(null);
  }, [setHint]);

  const onDrop = useCallback((event: DragEvent<HTMLDivElement>) => {
    const defId = event.dataTransfer.getData("application/x-mini4qu-piece");
    if (!defId) return;
    event.preventDefault();
    setHint(null);
    const drop = dropPoint(event);
    const store = useEditorStore.getState();
    if (drop.before) {
      // 按 Alt/Shift/Ctrl/⌘ 落下：命中模块时插到它前面，空白时插到第一块（起点）之前。
      const anchor = drop.index >= 0 ? store.track.pieces[drop.index] : store.track.pieces[0];
      store.addPieceAt(defId, drop.world, anchor ? { beforeUid: anchor.uid } : {});
    } else {
      store.addPieceAt(defId, drop.world, { afterUid: drop.index >= 0 ? store.track.pieces[drop.index]?.uid ?? null : null });
    }
  }, [dropPoint, setHint]);

  return (
    <div className="absolute inset-0" onDragOver={onDragOver} onDrop={onDrop} onDragLeave={onDragLeave}>
      {children}
      <canvas ref={hintCanvasRef} className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden />
    </div>
  );
}
