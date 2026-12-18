"use client";

import { useCallback, useEffect, useRef } from "react";
import { toast } from "sonner";
import { createId } from "@/core/model/factory";
import { trackSchema } from "@/core/model/schema";
import type { Piece, Track } from "@/core/model/types";
import { renderTrackImage } from "@/render2d/export";
import { getRepository } from "@/storage/local-repository";
import { safeFileName } from "@/lib/file-name";
import { downloadBlob } from "@/lib/download-data-url";
import { useEditorStore } from "@/state/editor-store";

/**
 * 赛道的保存、草稿自动保存与恢复。
 *
 * - 内容有未保存的修改时，停止操作 2 秒后把草稿写入本地数据库
 * - 打开编辑器时发现有草稿就恢复，并提示
 * - 点击保存：写入本地数据库并生成缩略图，草稿随之清除
 */

/** 停止编辑多久后写草稿（毫秒） */
const DRAFT_DELAY = 2000;

/** 本地记录最近打开的已保存赛道，刷新后自动打开它 */
const LAST_TRACK_KEY = "mini4qu.lastTrackId";

/** localStorage 在隐私模式或配额满时会抛异常；记住最近赛道是辅助功能，失败不影响主流程 */
function rememberTrack(id: string): void {
  try {
    window.localStorage.setItem(LAST_TRACK_KEY, id);
  } catch {
    // 忽略：赛道本身已保存到 IndexedDB
  }
}

function recallTrack(): string | null {
  try {
    return window.localStorage.getItem(LAST_TRACK_KEY);
  } catch {
    return null;
  }
}

/**
 * 草稿是否已经与已保存内容一致。
 * updatedAt 单独不够：rename 不更新时间戳，改名草稿会被误判为“已保存”而丢弃。
 */
export function isDraftAlreadySaved(draft: Track, saved: Track): boolean {
  // 草稿与已保存赛道都来自本地数据库/外部导入；单个坏对象或抛错的 getter 不能
  // 中断草稿恢复流程。无法安全比较时按「未保存」处理，保留草稿而不是误丢弃。
  if (!draft || !saved || typeof draft !== "object" || typeof saved !== "object") return false;
  const read = (track: Track, key: "id" | "name" | "updatedAt"): unknown => {
    try {
      return track[key];
    } catch {
      return undefined;
    }
  };
  if (read(draft, "id") === undefined || read(saved, "id") === undefined) return false;
  return read(saved, "id") === read(draft, "id")
    && read(saved, "name") === read(draft, "name")
    && read(saved, "updatedAt") === read(draft, "updatedAt");
}

/** 两块模块的所有编辑字段是否一致 */
function samePiece(left: Piece, right: Piece): boolean {
  // 草稿/当前赛道来自本地数据库或外部导入；单个模块项损坏时视为不同，避免读取 uid 抛错中断恢复流程。
  if (!left || !right || typeof left !== "object" || typeof right !== "object") return false;
  return left.uid === right.uid
    && left.defId === right.defId
    && left.turn === right.turn
    && left.flip === right.flip
    && left.reverse === right.reverse
    && left.autoTurn === right.autoTurn
    && left.free?.x === right.free?.x
    && left.free?.y === right.free?.y
    && left.free?.heading === right.free?.heading;
}

/**
 * 草稿与当前赛道是否有实质差异，值得恢复。
 * 不能只看 pieces.length > 1：只有一块模块或仅改名的草稿同样是用户编辑。
 * 空草稿（同一 id、同一名称、零模块）不恢复，避免自动保存的空壳覆盖当前赛道。
 */
export function hasDraftChanges(draft: Track, current: Track): boolean {
  // 草稿来自本地数据库/外部导入；模块容器损坏时没有可安全恢复的编辑，按无变化处理，
  // 避免读取 length/some 时抛错让整个恢复流程静默中断。
  if (!draft || !Array.isArray(draft.pieces)) return false;
  // 当前赛道同样可能损坏；此时草稿与之对比必然不同，视为可恢复，避免读取 length 抛错。
  if (!current || !Array.isArray(current.pieces)) return true;
  if (draft.pieces.length === 0 && draft.name === current.name && draft.id === current.id) return false;
  return draft.id !== current.id
    || draft.name !== current.name
    || draft.rails !== current.rails
    || draft.pieces.length !== current.pieces.length
    || draft.pieces.some((piece, index) => !samePiece(piece, current.pieces[index]!));
}

export function useTrackPersistence() {
  const timer = useRef<number | undefined>(undefined);
  const repo = useRef(getRepository());
  const saving = useRef(false);

  const save = useCallback(async () => {
    // 连点保存按钮时跳过重复请求：本函数会持续保存直到覆盖最新的编辑
    if (saving.current) return;
    saving.current = true;
    try {
      let savedName = "";
      // 异步保存期间用户可能继续编辑；循环直到落盘的就是当前最新内容，
      // 否则第二次点击被 saving.current 挡掉、markSaved 又只标记旧版本，
      // 用户会看到「已保存」但新编辑其实没落盘。
      while (true) {
        const track = useEditorStore.getState().track;
        const thumbnail = renderTrackImage(track, { width: 320, showLabels: false })?.toDataURL("image/png");
        await repo.current.save(track, thumbnail);
        await repo.current.clearDraft();
        // 只标记实际被保存的那份内容；异步期间的新编辑仍保持「未保存」
        useEditorStore.getState().markSaved(track);
        // 保存成功后立即记住这条赛道：markSaved 不改变 track 引用，草稿订阅不会触发，
        // 若只靠订阅写 LAST_TRACK_KEY，关闭浏览器后可能恢复不到刚保存的赛道。
        rememberTrack(track.id);
        savedName = track.name;
        // markSaved 不改引用；若引用已变说明期间有新编辑，继续保存最新版本
        if (useEditorStore.getState().track === track) break;
      }
      toast.success(`已保存「${savedName}」`);
    } catch (error) {
      toast.error("保存失败", { description: error instanceof Error ? error.message : undefined });
    } finally {
      saving.current = false;
    }
  }, []);

  // 打开编辑器时：恢复草稿，或确认当前赛道是否已保存过
  useEffect(() => {
    const repository = repo.current;
    let cancelled = false;
    // 恢复有两次 await；期间用户可能已经开始编辑。记录进入时的引用，
    // 后续每次写状态前都确认赛道没被改动，避免用旧草稿覆盖新编辑。
    const initialTrack = useEditorStore.getState().track;
    (async () => {
      const draft = await repository.getDraft();
      const current = useEditorStore.getState().track;
      if (cancelled) return;
      if (draft && hasDraftChanges(draft, current)) {
        const saved = await repository.get(draft.id);
        if (cancelled) return;
        // 只有当前打开的就是这条赛道才清草稿，否则保留草稿，
        // 避免静默丢弃别的赛道的未保存编辑。
        if (saved && isDraftAlreadySaved(draft, saved)) {
          if (draft.id === current.id) {
            useEditorStore.getState().markSaved();
            await repository.clearDraft();
          }
          return;
        }
        // await get(draft.id) 期间用户可能已编辑，此时放弃恢复，不能覆盖用户的修改
        if (useEditorStore.getState().track !== initialTrack) return;
        useEditorStore.getState().setTrack(draft);
        // 草稿若对应一条已保存赛道，恢复后标记为「编辑中·未保存」
        if (saved) useEditorStore.getState().markUnsavedButPersisted();
        toast.success("已恢复上次未保存的编辑", { description: draft.name });
        return;
      }
      // 没有草稿时，重新打开上次保存的赛道
      const lastId = recallTrack();
      if (lastId && lastId !== current.id) {
        const last = await repository.get(lastId);
        if (cancelled) return;
        // 同上：await 期间发生编辑就不再载入旧赛道
        if (useEditorStore.getState().track !== initialTrack) return;
        if (last) {
          useEditorStore.getState().loadTrack(last);
          return;
        }
      }
      const saved = await repository.get(current.id);
      // 只读的“已保存”确认同样不能在用户编辑后把新内容误标为已保存
      if (!cancelled && useEditorStore.getState().track === initialTrack && saved?.updatedAt === current.updatedAt) {
        useEditorStore.getState().markSaved();
      }
    })().catch(() => {
      // 浏览器禁用 IndexedDB（如 Safari 隐私模式）时，跳过草稿/历史恢复；
      // 编辑器本身仍可正常创建和编辑赛道，保存失败会在按钮处提示。
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // 内容变化后延时写草稿
  useEffect(() => {
    const unsubscribe = useEditorStore.subscribe((state, previous) => {
      if (state.track === previous.track) return;
      window.clearTimeout(timer.current);
      if (state.track === state.savedSnapshot) {
        void repo.current.clearDraft().catch(() => undefined);
        if (state.persisted) rememberTrack(state.track.id);
        return;
      }
      timer.current = window.setTimeout(() => {
        // 草稿是辅助功能，索引库不可用时静默失败即可，但不能留下未处理的 Promise rejection
        void repo.current.saveDraft(useEditorStore.getState().track).catch(() => undefined);
      }, DRAFT_DELAY);
    });
    return () => {
      unsubscribe();
      window.clearTimeout(timer.current);
    };
  }, []);

  return { save };
}

/** 导出为 JSON 文件 */
export function exportTrackFile(track: Track): void {
  const blob = new Blob([JSON.stringify(track, null, 2)], { type: "application/json" });
  downloadBlob(blob, `${safeFileName(track.name)}.mini4qu.json`);
}

/** 赛道 JSON 通常几十 KB；限制 5MB 避免误选大文件把浏览器读卡死 */
const MAX_IMPORT_BYTES = 5 * 1024 * 1024;

/**
 * 去掉文本开头的 UTF-8 BOM。Windows 记事本等编辑器另存为 UTF-8 时会写入 BOM，
 * JSON.parse 不接受它，导致本来合法的赛道文件被判成「不是有效的 JSON」。
 * 只处理开头的单个 BOM，不碰正文里的零宽字符（那些是合法 JSON 内容）。
 */
export function stripUtf8Bom(text: string): string {
  // 损坏的 File.text() 实现可能解析出非字符串；直接读 charCodeAt 会抛 TypeError，
  // 让本该是「不是有效的 JSON」的导入失败变成未处理的原始异常。
  if (typeof text !== "string") return "";
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
}

/** 从 JSON 文件导入，格式不正确时抛出错误 */
export async function importTrackFile(file: File): Promise<Track> {
  if (typeof file?.size !== "number" || !Number.isFinite(file.size) || file.size > MAX_IMPORT_BYTES) {
    throw new Error("文件过大，请选择赛道 JSON 文件（小于 5 MB）");
  }
  let text: string;
  try {
    text = await file.text();
  } catch {
    // 读取可能被浏览器/系统中断；统一成和其他导入失败一致的可读错误，避免弹窗显示原始异常。
    throw new Error("文件读取失败，请重试");
  }
  let json: unknown;
  try {
    json = JSON.parse(stripUtf8Bom(text));
  } catch {
    throw new Error("文件不是有效的 JSON");
  }
  const result = trackSchema.safeParse(json);
  if (!result.success) {
    throw new Error("文件不是本编辑器的赛道格式");
  }
  // 导入的赛道当作一条新赛道，避免覆盖本地同名的已保存赛道
  return { ...result.data, id: createId(), createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
}
