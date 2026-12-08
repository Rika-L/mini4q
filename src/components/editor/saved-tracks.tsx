"use client";

import { Pencil, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { formatDateTime } from "@/lib/file-name";
import { getRepository } from "@/storage/local-repository";
import type { SavedTrackMeta } from "@/storage/repository";
import { useEditorStore } from "@/state/editor-store";


/**
 * 已保存赛道列表：载入、重命名、删除。
 * 数据来自浏览器本地数据库。
 */
export function SavedTracksSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const [items, setItems] = useState<SavedTrackMeta[]>([]);
  const [editing, setEditing] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [confirming, setConfirming] = useState<string | null>(null);
  const currentId = useEditorStore((state) => state.track.id);

  const repository = getRepository();
  const reload = useCallback(async () => {
    setItems(await repository.list());
  }, [repository]);

  // 打开列表时读取本地数据库
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    void repository.list().then((list) => {
      if (!cancelled) setItems(list);
    });
    return () => {
      cancelled = true;
    };
  }, [open, repository]);

  const load = async (id: string) => {
    const track = await repository.get(id);
    if (!track) {
      toast.error("这条赛道已经不存在");
      void reload();
      return;
    }
    useEditorStore.getState().loadTrack(track);
    onOpenChange(false);
    toast.success(`已载入「${track.name}」`);
  };

  const rename = async (id: string) => {
    const trimmed = name.trim();
    const track = await repository.get(id);
    if (track && trimmed) {
      await repository.save({ ...track, name: trimmed });
      if (id === currentId) useEditorStore.getState().rename(trimmed);
    }
    setEditing(null);
    void reload();
  };

  const remove = async (id: string) => {
    await repository.remove(id);
    if (id === currentId) useEditorStore.getState().markUnsaved();
    setConfirming(null);
    void reload();
    toast.success("已删除");
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="flex w-80 flex-col gap-0">
        <SheetHeader>
          <SheetTitle>已保存赛道</SheetTitle>
          <SheetDescription>保存在这台设备的浏览器里，清理浏览器数据会丢失，建议同时导出文件备份。</SheetDescription>
        </SheetHeader>
        <ul className="min-h-0 flex-1 list-none overflow-y-auto px-4 pb-4">
          {items.length === 0 && <li className="py-8 text-center text-sm text-muted-foreground">还没有保存过赛道</li>}
          {items.map((item) => (
            <li key={item.id} className="flex items-center gap-3 border-b py-3 last:border-b-0">
              {item.thumbnail ? (
                // eslint-disable-next-line @next/next/no-img-element -- 缩略图是本地生成的 data URL，不需要图片优化
                <img src={item.thumbnail} alt="" className="h-12 w-20 shrink-0 rounded-md border object-contain bg-white" />
              ) : (
                <div className="h-12 w-20 shrink-0 rounded-md border bg-muted" />
              )}
              <div className="min-w-0 flex-1">
                {editing === item.id ? (
                  <form
                    className="flex items-center gap-1"
                    onSubmit={(event) => {
                      event.preventDefault();
                      void rename(item.id);
                    }}
                  >
                    <input
                      autoFocus
                      value={name}
                      maxLength={40}
                      aria-label="新的赛道名称"
                      className="h-7 w-full rounded-md border bg-background px-2 text-sm outline-none focus:border-ring"
                      onChange={(event) => setName(event.target.value)}
                    />
                    <Button size="xs" type="submit">
                      确定
                    </Button>
                  </form>
                ) : (
                  <button
                    type="button"
                    className="block w-full truncate text-left text-sm font-medium hover:underline"
                    onClick={() => load(item.id)}
                    title="载入这条赛道"
                  >
                    {item.name}
                  </button>
                )}
                <p className="text-xs text-muted-foreground">{formatDateTime(item.updatedAt)}</p>
              </div>
              <div className="flex shrink-0 flex-col gap-1">
                <Button
                  size="icon-xs"
                  variant="ghost"
                  aria-label={`重命名 ${item.name}`}
                  onClick={() => {
                    setEditing(item.id);
                    setName(item.name);
                  }}
                >
                  <Pencil className="size-3.5" />
                </Button>
                {confirming === item.id ? (
                  <Button size="xs" variant="destructive" onClick={() => remove(item.id)}>
                    确认
                  </Button>
                ) : (
                  <Button size="icon-xs" variant="ghost" aria-label={`删除 ${item.name}`} onClick={() => setConfirming(item.id)}>
                    <Trash2 className="size-3.5" />
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      </SheetContent>
    </Sheet>
  );
}
