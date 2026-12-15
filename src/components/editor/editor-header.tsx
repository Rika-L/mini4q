"use client";

import { FolderOpen, MoreHorizontal, Save } from "lucide-react";
import { useRef, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { useEditorStore } from "@/state/editor-store";
import { SavedTracksSheet } from "./saved-tracks";
import { needsDiscardConfirmation } from "./discard-confirmation";

/**
 * 编辑器顶栏：返回、赛道名称、保存状态、保存按钮、已保存赛道和更多操作。
 */
export interface HeaderActions {
  save: () => void;
  newTrack: () => void;
  saveImage: () => void;
  importFile: (file: File) => void;
  exportFile: () => void;
}

export function EditorHeader({ actions }: { actions: HeaderActions }) {
  const track = useEditorStore((state) => state.track);
  const savedSnapshot = useEditorStore((state) => state.savedSnapshot);
  const persisted = useEditorStore((state) => state.persisted);
  const dirty = track !== savedSnapshot;
  const [menuOpen, setMenuOpen] = useState(false);
  const [savedOpen, setSavedOpen] = useState(false);
  const [confirmNew, setConfirmNew] = useState(false);
  const pieceCount = useEditorStore((state) => state.track.pieces.length);

  const pickNewTrack = () => {
    setMenuOpen(false);
    if (needsDiscardConfirmation(dirty, pieceCount)) setConfirmNew(true);
    else actions.newTrack();
  };

  return (
    <header className="flex h-10 shrink-0 items-center justify-between gap-2 border-b px-2">
      <div className="flex min-w-0 flex-1 items-center gap-1.5">
        <TrackNameInput key={`${track.id}:${track.name}`} />
        <Badge variant={dirty || !persisted ? "secondary" : "outline"} className="shrink-0 px-1.5 py-0 text-[10px]">
          {dirty || !persisted ? "未保存" : "已保存"}
        </Badge>
      </div>

      <div className="flex shrink-0 items-center gap-0.5">
        <Button size="sm" className="max-sm:h-8 max-sm:px-2" onClick={actions.save} title="保存到浏览器本地 (Ctrl+S)">
          <Save className="size-3.5" data-icon="inline-start" />
          <span className="max-sm:sr-only">保存</span>
        </Button>
        <Button size="icon-sm" className="max-sm:size-8" variant="ghost" aria-label="已保存赛道" title="已保存赛道" onClick={() => setSavedOpen(true)}>
          <FolderOpen className="size-3.5" />
        </Button>

        <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
          <SheetTrigger
            render={<Button size="icon-sm" className="max-sm:size-8" variant="ghost" aria-label="更多操作" title="更多操作" />}
          >
            <MoreHorizontal className="size-3.5" />
          </SheetTrigger>
          <SheetContent side="right" className="w-[min(18rem,85vw)] max-h-[85dvh] overflow-y-auto pb-[env(safe-area-inset-bottom)]">
            <SheetHeader>
              <SheetTitle>更多操作</SheetTitle>
              <SheetDescription className="sr-only">新建赛道、保存图片、导入与导出文件</SheetDescription>
            </SheetHeader>
            <div className="flex flex-col gap-1 px-4">
              <MenuButton onClick={pickNewTrack}>新建赛道</MenuButton>
              <MenuButton
                onClick={() => {
                  setMenuOpen(false);
                  actions.saveImage();
                }}
              >
                保存图片（PNG）
              </MenuButton>
              <MenuButton
                onClick={() => {
                  setMenuOpen(false);
                  actions.exportFile();
                }}
              >
                导出赛道文件
              </MenuButton>
              <label className="flex h-9 cursor-pointer items-center rounded-lg px-2 text-sm hover:bg-muted">
                导入赛道文件
                <input
                  type="file"
                  accept=".json,application/json"
                  className="sr-only"
                  aria-label="导入赛道文件"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    event.target.value = "";
                    if (file) {
                      setMenuOpen(false);
                      actions.importFile(file);
                    }
                  }}
                />
              </label>
            </div>
          </SheetContent>
        </Sheet>
      </div>

      <SavedTracksSheet open={savedOpen} onOpenChange={setSavedOpen} />

      <AlertDialog open={confirmNew} onOpenChange={setConfirmNew}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>放弃当前的修改？</AlertDialogTitle>
            <AlertDialogDescription>当前赛道还有未保存的修改，新建赛道后这些修改会丢失。</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>继续编辑</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                setConfirmNew(false);
                actions.newTrack();
              }}
            >
              新建
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </header>
  );
}

function MenuButton({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" className="flex h-9 items-center rounded-lg px-2 text-left text-sm hover:bg-muted" onClick={onClick}>
      {children}
    </button>
  );
}

/** 赛道名称输入框：回车或失焦时生效。切换赛道时随 key 重新挂载，显示新的名称 */
function TrackNameInput() {
  const rename = useEditorStore((state) => state.rename);
  const savedName = useEditorStore.getState().track.name;
  const [name, setName] = useState(savedName);
  const cancelled = useRef(false);
  const commit = () => {
    if (cancelled.current) {
      cancelled.current = false;
      setName(useEditorStore.getState().track.name);
      return;
    }
    rename(name);
    // rename 可能拒绝（空名/仅空白/未变化），从 store 读回实际名称保持一致
    setName(useEditorStore.getState().track.name);
  };

  return (
    <input
      value={name}
      maxLength={40}
      aria-label="赛道名称"
      className="h-7 min-w-0 flex-1 rounded-md border border-transparent bg-transparent px-1.5 text-sm font-semibold outline-none hover:border-border focus:border-ring focus:ring-3 focus:ring-ring/50"
      onChange={(event) => {
        // Esc 后若浏览器未触发 blur，残留的取消标志会吞掉下次提交；任何新输入都清除它
        cancelled.current = false;
        setName(event.target.value);
      }}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === "Enter") event.currentTarget.blur();
        // Esc 放弃本次改名：恢复 store 中的实际名称并失焦，避免 blur 时又把草稿提交
        if (event.key === "Escape") {
          cancelled.current = true;
          event.currentTarget.blur();
        }
      }}
    />
  );
}
