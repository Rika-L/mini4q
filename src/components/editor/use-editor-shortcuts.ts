"use client";

import { useEffect } from "react";
import { TURN_STEP } from "@/core/model/types";
import { useEditorStore } from "@/state/editor-store";

/**
 * 编辑器的键盘快捷键：
 * - Delete / Backspace：删除选中模块
 * - Ctrl/Cmd + Z：撤销；Ctrl/Cmd + Shift + Z 或 Ctrl + Y：重做
 * - Ctrl/Cmd + S：保存
 * - Q / E：顺 / 逆旋选中模块 15°；Shift + Q / E：顺 / 逆旋 90°
 * - F：左右镜像；R：反接坡道
 * - Esc：取消选中
 * 焦点在输入框里时不处理，避免影响输入。
 */
export function useEditorShortcuts({ onSave }: { onSave?: () => void } = {}) {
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
      if (inTextField || inModal) return;
      // 文本输入框内的 Ctrl+Z/Y 交给浏览器撤销文本编辑；对话框打开时同样不干预赛道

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
      }

      if ((event.key === "Delete" || event.key === "Backspace") && store.selectedUid) {
        // 任意模块（含起点）都可以删除；Backspace 还要拦住，避免浏览器后退
        event.preventDefault();
        store.removeSelected();
        return;
      }
      if (event.key === "Escape") store.select(null);
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onSave]);
}
