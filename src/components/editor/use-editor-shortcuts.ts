"use client";

import { useEffect } from "react";
import { TURN_STEP } from "@/core/model/types";
import { TURN_MODES, turnModeOf, useEditorStore } from "@/state/editor-store";

/**
 * 编辑器的键盘快捷键：
 * - Delete / Backspace：删除选中模块
 * - Ctrl/Cmd + Z：撤销；Ctrl/Cmd + Shift + Z 或 Ctrl + Y：重做
 * - Ctrl/Cmd + S：保存
 * - Q / E：顺 / 逆旋选中模块 15°；Shift + Q / E：顺 / 逆旋 90°
 * - F：左右镜像；R：反接坡道
 * - 方向键：轻推选中模块 1cm；Shift+方向键按当前网格步长（默认 10cm）
 * - Ctrl/Cmd+D：复制选中模块；Ctrl/Cmd+A：全选
 * - Ctrl/Cmd+Shift+A：反选模块
 * - Ctrl/Cmd+C / V：复制 / 粘贴模块（内部剪贴板，可连续粘贴）
 * - 1 / 2 / 3：切换 2D / 3D / Canvas 预览；G：网格；L：标注；0：适应窗口；+/-：缩放
 * - Alt+G / Alt+Shift+G：循环增大 / 减小网格步长
 * - P：显示 / 隐藏问题详情；Shift+P：定位下一个问题
 * - 问题详情展开时：左右方向键循环切换全部 / 错误 / 警告筛选，上下方向键逐个定位问题
 * - M：切换多选模式（点选跳选 + 空白框选）
 * - Shift+[ / Shift+]：整条赛道逆时针 / 顺时针旋转 90°
 * - C：切换家族配色 / 高度配色
 * - S：选中赛道上所有同型号模块
 * - T：循环切换弯道转向模式（自动 → 右转 → 左转）
 * - ? 或 Ctrl/Cmd+/：显示快捷键说明
 * - Ctrl/Cmd+K：打开命令面板
 * - [ / ]：选择上一个 / 下一个模块
 * - F2：把画布缩放并居中到当前选区
 * - Shift+F2：跳到第一块 / 最后一块并居中（再按切换）
 * - Ctrl/⌘+Shift+Backspace：清空整条赛道（经确认弹窗）
 * - Esc：取消选中；赛道名输入框内放弃本次改名
 * 焦点在输入框里时不处理，避免影响输入。
 */
export function useEditorShortcuts({ onSave, onToggleHelp, onCommandPalette, onClearTrack, onToggleIssues, onNextIssue, onEscape, onCycleIssueFilter, onNavigateIssue }: { onSave?: () => void; onToggleHelp?: () => void; onCommandPalette?: () => void; onClearTrack?: () => void; onToggleIssues?: () => void; onNextIssue?: () => void; onEscape?: () => boolean; onCycleIssueFilter?: (direction: -1 | 1) => void; onNavigateIssue?: (direction: -1 | 1) => void } = {}) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const inTextField = !!target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable);
      // 模态对话框与右键菜单打开时，不响应赛道编辑快捷键
      const inModal = !!document.querySelector(
        '[role="dialog"][data-open], [role="alertdialog"][data-open], [role="dialog"][data-state="open"], [role="alertdialog"][data-state="open"], [role="menu"]',
      );

      const store = useEditorStore.getState();
      const key = event.key.toLowerCase();
      const modifier = event.ctrlKey || event.metaKey;

      // Ctrl/Cmd+S 始终保存：用户常在编辑赛道名称后直接按保存
      if (modifier && key === "s") {
        event.preventDefault();
        onSave?.();
        return;
      }
      if (inTextField) return;
      // 文本输入框内的 Ctrl+Z/Y 交给浏览器撤销文本编辑；对话框打开时同样不干预赛道

      // Dialog / Sheet / 右键菜单打开时，编辑快捷键（含保存以外的全部按键）都不应触发赛道操作。
      // Shift+F2 的首尾跳转、Delete 的全选删除等新增入口同样受此约束。
      if (inModal) return;

      // 整条赛道清空危险性高：无确认时不做；调用方通过 onClearTrack 提供确认弹窗。
      if (modifier && event.shiftKey && key === "backspace") {
        event.preventDefault();
        onClearTrack?.();
        return;
      }

      if (modifier && key === "d") {
        event.preventDefault();
        store.duplicateSelected();
        return;
      }
      if (modifier && key === "c") {
        event.preventDefault();
        store.copySelection();
        return;
      }
      if (modifier && key === "v") {
        event.preventDefault();
        store.pasteClipboard();
        return;
      }
      if (modifier && key === "a") {
        event.preventDefault();
        if (event.shiftKey) store.invertSelection();
        else store.selectAll();
        return;
      }
      if (modifier && key === "/") {
        event.preventDefault();
        onToggleHelp?.();
        return;
      }
      if (modifier && key === "k") {
        event.preventDefault();
        onCommandPalette?.();
        return;
      }

      // 视图与显示开关在没有选中模块时也可用。
      if (!modifier && !event.altKey && (key === "1" || key === "2" || key === "3")) {
        event.preventDefault();
        store.setViewMode(key === "1" ? "2d" : key === "2" ? "3d" : "canvas");
        return;
      }
      if (!modifier && !event.altKey && key === "g") {
        event.preventDefault();
        store.toggleGrid();
        return;
      }
      if (!modifier && event.altKey && key === "g") {
        event.preventDefault();
        store.cycleGridStep(event.shiftKey ? -1 : 1);
        return;
      }
      if (!modifier && !event.altKey && key === "l") {
        event.preventDefault();
        store.toggleLabels();
        return;
      }
      if (!modifier && !event.altKey && key === "m") {
        event.preventDefault();
        store.toggleMultiSelectMode();
        return;
      }
      if (!modifier && !event.altKey && key === "p") {
        event.preventDefault();
        if (event.shiftKey) onNextIssue?.();
        else onToggleIssues?.();
        return;
      }
      if (!modifier && !event.altKey && !event.shiftKey && key === "c") {
        event.preventDefault();
        store.setColorMode(store.colorMode === "family" ? "height" : "family");
        return;
      }
      // 真实键盘按下 Shift+[ / Shift+] 时，浏览器报告的 key 是 { / }；只匹配 [ / ] 会让整条赛道旋转快捷键永远失效。
      if (!modifier && !event.altKey && event.shiftKey && (event.key === "[" || event.key === "{" || event.key === "]" || event.key === "}")) {
        event.preventDefault();
        store.rotateTrack(event.key === "[" || event.key === "{" ? 90 : -90);
        return;
      }
      if (!modifier && !event.altKey && (event.key === "[" || event.key === "]")) {
        event.preventDefault();
        store.selectRelative(event.key === "[" ? -1 : 1);
        return;
      }
      if (!modifier && !event.altKey && event.key === "F2") {
        event.preventDefault();
        if (event.shiftKey) {
          const lastIndex = store.track.pieces.length - 1;
          const head = store.selection?.head ?? store.track.pieces.findIndex((piece) => piece.uid === store.selectedUid);
          const atLast = store.selection
            ? head >= lastIndex
            : head === lastIndex || head < 0;
          store.focusPieceByIndex(atLast ? 0 : -1);
        } else {
          store.focusSelection();
        }
        return;
      }
      if (!modifier && !event.altKey && (event.key === "0" || key === "home")) {
        event.preventDefault();
        store.fitToView();
        return;
      }
      if (!modifier && !event.altKey && (event.key === "+" || event.key === "=" || key === "equal")) {
        event.preventDefault();
        store.zoomBy(1.25);
        return;
      }
      if (!modifier && !event.altKey && (event.key === "-" || event.key === "_" || key === "minus")) {
        event.preventDefault();
        store.zoomBy(1 / 1.25);
        return;
      }
      if (!modifier && !event.altKey && (key === "?" || (event.shiftKey && event.key === "/"))) {
        event.preventDefault();
        onToggleHelp?.();
        return;
      }

      if (modifier && key === "z") {
        event.preventDefault();
        if (event.shiftKey) store.redo();
        else store.undo();
        return;
      }
      if (modifier && key === "y") {
        event.preventDefault();
        store.redo();
        return;
      }
      if (modifier || event.altKey) return;

      if (store.selectedUid) {
        if (key === "q") {
          event.preventDefault();
          store.rotateSelected(event.shiftKey ? -90 : -TURN_STEP);
          return;
        }
        if (key === "e") {
          event.preventDefault();
          store.rotateSelected(event.shiftKey ? 90 : TURN_STEP);
          return;
        }
        if (key === "f") {
          event.preventDefault();
          store.toggleFlipSelected();
          return;
        }
        if (key === "r") {
          event.preventDefault();
          store.toggleReverseSelected();
          return;
        }
        if (key === "s") {
          event.preventDefault();
          store.selectSameType();
          return;
        }
        if (key === "t") {
          event.preventDefault();
          const current = store.track.pieces.find((piece) => piece.uid === store.selectedUid);
          const mode = current ? turnModeOf(current) : "auto";
          store.setTurnMode(TURN_MODES[(TURN_MODES.indexOf(mode) + 1) % TURN_MODES.length]!);
          return;
        }
      }

      if ((event.key === "Delete" || event.key === "Backspace") && store.selectedUid) {
        // 任意模块（含起点）都可以删除；Backspace 还要拦住，避免浏览器后退
        event.preventDefault();
        store.removeSelected();
        return;
      }

      // 方向键微移：仅在 2D 编辑视图生效，避免干扰 3D / Canvas 的相机方向键操作。
      if (onCycleIssueFilter && (event.key === "ArrowLeft" || event.key === "ArrowRight")) {
        event.preventDefault();
        onCycleIssueFilter(event.key === "ArrowLeft" ? -1 : 1);
        return;
      }
      if (onNavigateIssue && (event.key === "ArrowUp" || event.key === "ArrowDown")) {
        event.preventDefault();
        onNavigateIssue(event.key === "ArrowUp" ? -1 : 1);
        return;
      }
      if (store.selectedUid && store.viewMode === "2d" && event.key.startsWith("Arrow")) {
        const step = event.shiftKey ? (store.gridStep ?? 10) : 1;
        const delta: Record<string, [number, number]> = {
          ArrowLeft: [-step, 0],
          ArrowRight: [step, 0],
          ArrowUp: [0, step],
          ArrowDown: [0, -step],
        };
        const move = delta[event.key];
        if (move) {
          event.preventDefault();
          store.nudgeSelection(move[0], move[1]);
          return;
        }
      }
      if (event.key === "Escape") {
        if (onEscape?.()) return;
        store.select(null);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onSave, onToggleHelp, onCommandPalette, onClearTrack, onToggleIssues, onNextIssue, onEscape, onCycleIssueFilter, onNavigateIssue]);
}
