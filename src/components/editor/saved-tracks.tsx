"use client";

import { Copy, Pencil, Search, Trash2 } from "lucide-react";
import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { BUILTIN_TRACKS, copyBuiltinTrack } from "@/core/builtin-tracks";
import { withBasePath } from "@/lib/base-path";
import { formatDateTime, sanitizeTrackName } from "@/lib/file-name";
import { getRepository } from "@/storage/local-repository";
import type { SavedTrackMeta } from "@/storage/repository";
import { useEditorStore } from "@/state/editor-store";
import { filterSavedTracks } from "./track-filter";
import { needsDiscardConfirmation } from "./discard-confirmation";
import { trackNameDisplay } from "./track-name-display";
import { quickLoadTrack } from "./saved-track-quick-load";


/**
 * 已保存赛道列表：载入、重命名、删除。
 * 数据来自浏览器本地数据库。
 */
export function SavedTracksSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const [items, setItems] = useState<SavedTrackMeta[]>([]);
  const [editing, setEditing] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [query, setQuery] = useState("");
  const [confirming, setConfirming] = useState<string | null>(null);
  // 有待载入操作且当前有未保存编辑时，先确认再执行，避免丢失用户修改
  const [pending, setPending] = useState<{ label: string; run: () => void } | null>(null);
  const currentId = useEditorStore((state) => state.track.id);
  const track = useEditorStore((state) => state.track);
  const savedSnapshot = useEditorStore((state) => state.savedSnapshot);
  const dirty = track !== savedSnapshot;

  const guardLoad = (label: string, run: () => void, sameTrack = false) => {
    if (needsDiscardConfirmation(dirty, track.pieces.length, sameTrack)) setPending({ label, run });
    else run();
  };

  const repository = useMemo(() => getRepository(), []);
  const filteredItems = useMemo(() => filterSavedTracks(items, query), [items, query]);
  const quickLoad = quickLoadTrack(filteredItems, query);
  const reload = useCallback(async () => {
    try {
      setItems(await repository.list());
    } catch {
      // 存储不可用时显示空列表，不让未处理的 rejection 冒出
      setItems([]);
    }
  }, [repository]);

  // 打开列表时读取本地数据库
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    void repository.list()
      .then((list) => { if (!cancelled) setItems(list); })
      .catch(() => { if (!cancelled) setItems([]); });
    return () => {
      cancelled = true;
    };
  }, [open, repository]);

  const load = async (id: string) => {
    try {
      const track = await repository.get(id);
      if (!track) {
        toast.error("这条赛道已经不存在");
        void reload();
        return;
      }
      // 点击当前已载入的赛道时不要重复载入，否则会白白清空撤销历史
      if (track.id === currentId) {
        onOpenChange(false);
        return;
      }
      useEditorStore.getState().loadTrack(track);
      onOpenChange(false);
      toast.success(`已载入「${trackNameDisplay(track.name)}」`);
    } catch {
      toast.error("载入失败，请重试");
    }
  };

  const duplicate = (index: number) => {
    const template = BUILTIN_TRACKS[index];
    if (!template) return;
    const copy = copyBuiltinTrack(template);
    // 副本是全新的未保存赛道：用 setTrack 载入（loadTrack 会误标为「已保存」）
    useEditorStore.getState().setTrack(copy);
    onOpenChange(false);
    toast.success(`已复制「${template.name}」，可自由编辑`);
  };

  const rename = async (id: string) => {
    // 与编辑器内改名共用同一清理规则：控制字符会破坏列表单行显示和导出文件名
    const trimmed = sanitizeTrackName(name);
    if (!trimmed) {
      toast.error("赛道名称不能为空");
      return;
    }
    try {
      const track = await repository.get(id);
      if (track) {
        await repository.save({ ...track, name: trimmed });
        if (id === currentId) {
          // 数据库已写入新名称，同步当前赛道与快照的名称，保留其他编辑的「未保存」状态
          useEditorStore.getState().renameSaved(trimmed);
        }
      }
      setEditing(null);
      void reload();
    } catch {
      toast.error("重命名失败，请重试");
    }
  };

  const remove = async (id: string) => {
    try {
      await repository.remove(id);
      if (id === currentId) useEditorStore.getState().markUnsaved();
      setConfirming(null);
      void reload();
      toast.success("已删除");
    } catch {
      toast.error("删除失败，请重试");
    }
  };

  return (
    <Fragment>
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="flex w-[min(20rem,85vw)] max-h-[85dvh] flex-col gap-0 overflow-y-auto pb-[env(safe-area-inset-bottom)]">
        <SheetHeader>
          <SheetTitle>已保存赛道</SheetTitle>
          <SheetDescription>内置赛道只读；复制后即可修改。个人赛道保存在本机浏览器里。</SheetDescription>
        </SheetHeader>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4">
          <h3 className="mb-2 mt-4 text-xs font-semibold uppercase tracking-wide text-muted-foreground">内置赛道 · 只读</h3>
          <ul className="list-none">
            {BUILTIN_TRACKS.map((track, index) => (
              <li key={track.id} className="flex items-start gap-2 border-b py-3 last:border-b-0">
                {track.prototypeImage ? (
                  // eslint-disable-next-line @next/next/no-img-element -- 本地官方原型图，不需要图片优化
                  <img src={withBasePath(track.prototypeImage)} alt={`${track.name} 官方原型图`} className="h-12 w-20 shrink-0 rounded border object-contain bg-white" />
                ) : (
                  <div className="h-12 w-20 shrink-0 rounded border bg-muted" />
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium" title={track.name}>{track.name}</p>
                  <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground" title={track.competition}>{track.competition}</p>
                  {track.officialLength && <p className="mt-0.5 text-xs text-muted-foreground">{track.officialLength}</p>}
                  {track.prototypeSource && (
                    <a href={track.prototypeSource} target="_blank" rel="noreferrer" className="mt-0.5 inline-block text-xs text-primary hover:underline">
                      原型图来源
                    </a>
                  )}
                </div>
                <Button
                  size="icon-xs"
                  variant="ghost"
                  aria-label={`复制并编辑 ${track.name}`}
                  title="复制并编辑"
                  onClick={() => guardLoad(`复制「${track.name}」`, () => duplicate(index))}
                >
                  <Copy className="size-3.5" />
                </Button>
              </li>
            ))}
          </ul>
          <div className="mb-2 mt-6 flex items-center justify-between gap-2">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">已保存赛道</h3>
            <label className="relative flex-1 max-w-[10rem]">
              <Search className="pointer-events-none absolute left-2 top-1/2 size-3 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && quickLoad) {
                    event.preventDefault();
                    guardLoad(`载入「${trackNameDisplay(quickLoad.name)}」`, () => load(quickLoad.id), quickLoad.id === currentId);
                  } else if (event.key === "Escape") setQuery("");
                }}
                placeholder="搜索赛道"
                aria-label="搜索已保存赛道"
                className="h-7 w-full rounded-md border bg-background pl-7 pr-2 text-xs outline-none focus:border-ring"
              />
            </label>
          </div>
          {quickLoad && <p className="mb-1 text-[10px] text-muted-foreground" aria-live="polite">回车载入「{trackNameDisplay(quickLoad.name)}」</p>}
          <ul className="list-none">
          {items.length === 0 && <li className="py-8 text-center text-sm text-muted-foreground">还没有保存过赛道</li>}
          {items.length > 0 && filteredItems.length === 0 && <li className="py-8 text-center text-sm text-muted-foreground">没有匹配的赛道</li>}
          {filteredItems.map((item) => (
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
                      onKeyDown={(event) => {
                        if (event.key === "Escape") setEditing(null);
                      }}
                    />
                    <Button size="xs" type="submit">
                      确定
                    </Button>
                  </form>
                ) : (
                  <button
                    type="button"
                    className="block w-full truncate text-left text-sm font-medium hover:underline"
                    onClick={() => guardLoad(`载入「${trackNameDisplay(item.name)}」`, () => load(item.id), item.id === currentId)}
                    title="载入这条赛道"
                  >
                    {trackNameDisplay(item.name)}
                  </button>
                )}
                <p className="text-xs text-muted-foreground">{formatDateTime(item.updatedAt)}</p>
              </div>
              <div className="flex shrink-0 flex-col gap-1">
                <Button
                  size="icon-xs"
                  variant="ghost"
                  aria-label={`重命名 ${trackNameDisplay(item.name)}`}
                  onClick={() => {
                    setEditing(item.id);
                    setName(trackNameDisplay(item.name));
                  }}
                >
                  <Pencil className="size-3.5" />
                </Button>
                {confirming === item.id ? (
                  <div className="flex items-center gap-1">
                    <Button size="xs" variant="ghost" aria-label="取消删除" onClick={() => setConfirming(null)}>
                      取消
                    </Button>
                    <Button size="xs" variant="destructive" onClick={() => remove(item.id)}>
                      确认
                    </Button>
                  </div>
                ) : (
                  <Button size="icon-xs" variant="ghost" aria-label={`删除 ${trackNameDisplay(item.name)}`} onClick={() => setConfirming(item.id)}>
                    <Trash2 className="size-3.5" />
                  </Button>
                )}
              </div>
            </li>
          ))}
          </ul>
        </div>
      </SheetContent>
    </Sheet>

    <AlertDialog open={pending !== null} onOpenChange={(open) => { if (!open) setPending(null); }}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>放弃当前的修改？</AlertDialogTitle>
          <AlertDialogDescription>{pending?.label ?? "载入其他赛道"}会替换当前赛道，未保存的修改将丢失。</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>继续编辑</AlertDialogCancel>
          <AlertDialogAction onClick={() => { pending?.run(); setPending(null); }}>
            确认
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
    </Fragment>
  );
}
