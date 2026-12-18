import { autoAlignTrack, buildLayout, isPortConnected, snapFreePose, type SnapTarget, type TrackLayout } from "@/core/geom";
import { advance } from "@/core/geom/sample";
import { clearTrack, duplicatePieces, insertPiece, pastePieces, removePiece, removePieces, rotatePiece, rotatePieces, rotateTrack, toggleFlip, translatePieces, updatePiece, updatePieces, type PiecePatch } from "@/core/edit";
import { createTrack } from "@/core/model/factory";
import { defaultTrack } from "@/core/presets";
import { getPieceDef } from "@/core/catalog";
import { isTurningPath, type FreePose, type Piece, type Track } from "@/core/model/types";
import { fitCamera, zoomCamera, type Camera } from "@/render2d/camera";
import { DEFAULT_COLOR_MODE } from "@/render2d/height-color";
import { normalizeAngle, rotate } from "@/core/geom/math";
import { sanitizeTrackName } from "@/lib/file-name";
import { clampPieceIndex } from "@/state/selection";
import { GRID_STEPS as SHARED_GRID_STEPS, normalizeGridStep } from "@/core/model/grid";
import { create, useStore } from "zustand";
import { temporal } from "zundo";

/**
 * 编辑器状态：赛道数据、选中项和 2D 视图。
 *
 * 约定：画布拖动、缩放时只改这里的 camera，画布组件通过订阅来重绘，
 * 不让 React 跟着每一次指针移动重新渲染。
 */

/** 撤销与重做的最大步数 */
export const HISTORY_LIMIT = 50;

/** 连续同向键盘编辑超过这个间隔后另起一次撤销记录 */
const EDIT_GROUP_INTERVAL_MS = 600;

/** 网格步长序列：快捷键、命令面板与工具栏共用同一组值（定义于 core/model/grid）。 */
export const GRID_STEPS = SHARED_GRID_STEPS;

interface EditBatch {
  startedAt: number;
  kind: "nudge" | "rotate";
  delta: string;
  track: Track;
}

let editBatch: EditBatch | null = null;

/** 删除操作前的选区快照：撤销删除时按 uid 恢复，避免删除时清空的选择永久丢失。 */
interface DeletedSelection {
  track: Track;
  uids: string[];
}
let deletedSelection: DeletedSelection | null = null;

function endEditBatch(): void {
  editBatch = null;
}

function extendEditBatch(_kind: EditBatch["kind"], _delta: string, track: Track, startedAt?: number): void {
  const batch = editBatch;
  if (!batch) return;
  editBatch = {
    startedAt: startedAt ?? batch.startedAt,
    kind: batch.kind,
    delta: batch.delta,
    track,
  };
}

function isContinuingEdit(kind: EditBatch["kind"], delta: string, now: number): boolean {
  const continuing = editBatch !== null
    && editBatch.kind === kind
    && editBatch.delta === delta
    && now - editBatch.startedAt <= EDIT_GROUP_INTERVAL_MS;
  if (!continuing) endEditBatch();
  return continuing;
}

/** 选中索引转 uid 集合：旋转/平移/复制共用，预分配避免每次 map 中间数组。 */
export function selectedUidsFromIndices(track: Track, indices: number[]): Set<string> {
  const uids = new Set<string>();
  for (let indexPosition = 0; indexPosition < indices.length; indexPosition++) {
    const piece = track.pieces[indices[indexPosition]!];
    if (piece) uids.add(piece.uid);
  }
  return uids;
}

const RENDERER_STORAGE_KEY = "mini4qu.rendererId";

/** 渲染器选择的默认值。SSR 与客户端首屏必须一致，否则 hydration 会不匹配 */
const DEFAULT_RENDERER_ID: RendererId = "jiangmen";

/** 渲染器选择只存在浏览器本地，不进入赛道 JSON；只在客户端挂载后调用 */
/** 渲染器偏好写入失败（隐私模式/配额满）不应影响应用初始化 */
function writeRendererId(id: RendererId): void {
  try {
    window.localStorage.setItem(RENDERER_STORAGE_KEY, id);
  } catch {
    // 忽略：仅影响刷新后 remembered 偏好
  }
}

function readRendererId(): RendererId {
  if (typeof window === "undefined") return DEFAULT_RENDERER_ID;
  // 旧版本存过 kunlun / native，两者都已合并到江门四驱联盟内核。
  // 如今只有唯一渲染器：不再读取旧值，只在客户端把它刷成默认值完成迁移。
  writeRendererId(DEFAULT_RENDERER_ID);
  return DEFAULT_RENDERER_ID;
}

/** 拖动模块过程中的状态。拖动只改变显示，松手时才写入赛道，所以撤销一步就是一个完整的拖动 */
export interface DragState {
  uid: string;
  /** 当前摆放位置（已经吸附） */
  pose: FreePose;
  /** 主吸附点（决定最终位姿），没有吸附时为 null */
  target: SnapTarget | null;
  /** 本次真正吸附命中的所有端口：两端同时可吸时有两个，用于画布同时高亮 */
  targets: SnapTarget[];
  /** 提示范围内但未吸附的端口：画布画空心环引导用户精确对齐 */
  hints: SnapTarget[];
  /** 多选整组拖动时，选区各模块在按下时的初始位姿 */
  groupOrigins?: Map<string, FreePose>;
  /** 多选整组拖动时，选区各模块按下时实际使用的镜像（autoTurn 已逐个解析） */
  groupFlips?: Map<string, boolean>;
  /** 多选整组拖动时，选区各模块的当前位姿（随指针更新） */
  groupPoses?: Map<string, FreePose>;
  /** 按下时模块的入口位姿（不含附加转角） */
  start: FreePose;
  /**
   * 按下时模块实际使用的镜像（autoTurn 已解析）。
   * 拖动期间固定它：否则自动转向会随位置反复翻转，吸附算出的出口与画面上的模块不是同一块，
   * 松手后还会再翻一次，看起来「吸不准」。
   */
  flip: boolean;
  /** 按下处的世界坐标 */
  origin: { x: number; y: number };
  /** 被拖模块在按下时布局中的下标；拖动期间布局不变，避免每帧按 uid 线性查找。 */
  pieceIndex?: number;
  /**
   * 紧随其后、原本接在被拖模块上的模块。拖动只移动选中的模块，
   * 所以按下时先把这个模块固定在原位，避免它被新的出口带着走。
   */
  following?: { uid: string; pose: FreePose };
  /**
   * 非连续多选时，选区中每个模块之后紧邻的未选中模块都要固定；
   * 否则选区间隙里的顺序拼接模块会被前一个被拖模块带着走。
   */
  followers?: Array<{ uid: string; pose: FreePose }>;
  /**
   * 按下时算好的布局：拖拽期间 track 不变，吸附只需要这份静态布局。
   * 缓存它避免 moveDrag 每帧重建整条赛道的采样。
   */
  layout: TrackLayout;
}

/**
 * 从布局里取出模块「不含附加转角」的入口位姿，用于写回 free。
 * addTurn 会把 turn 叠加到入口朝向上，写 free 时必须先扣掉，否则模块会转两次。
 */
export function freePoseFromLayout(piece: { entry: { x: number; y: number; heading: number }; piece: { turn: number } }): FreePose {
  return {
    x: piece.entry.x,
    y: piece.entry.y,
    heading: normalizeAngle(piece.entry.heading - piece.piece.turn),
  };
}

/** 拖动期间 track.pieces 不变；uid→下标索引按 track 引用缓存，避免每帧多选预览重建全量 Map。 */
const trackPieceIndexCache = new WeakMap<Track, Map<string, number>>();
function trackPieceIndex(track: Track): Map<string, number> {
  let index = trackPieceIndexCache.get(track);
  if (!index) {
    index = new Map<string, number>();
    for (let pieceIndex = 0; pieceIndex < track.pieces.length; pieceIndex++) {
      index.set(track.pieces[pieceIndex]!.uid, pieceIndex);
    }
    trackPieceIndexCache.set(track, index);
  }
  return index;
}

/** 拖动过程中显示的赛道：把被拖动模块换成当前摆放位置，并固定紧随其后的模块 */
export function trackWithDrag(track: Track, drag: DragState | null): Track {
  if (!drag) return track;
  const indices = trackPieceIndex(track);
  const index = indices.get(drag.uid) ?? -1;
  if (index < 0) return track;
  const pieces = [...track.pieces];
  const groupFlips = drag.groupFlips;
  const followers = drag.followers ?? [];
  // 多选整组：预览时把所有选中模块都换成当前位姿
  if (drag.groupPoses) {
    for (const [uid, pose] of drag.groupPoses) {
      const at = indices.get(uid) ?? -1;
      const current = pieces[at];
      if (current) {
        // 预览也固定各模块自己的解析镜像，避免 autoTurn 在拖动中重新翻面
        const flip = groupFlips?.get(uid);
        pieces[at] = { ...current, free: pose, autoTurn: false, ...(flip === undefined ? {} : { flip }) };
      }
    }
    if (drag.following) {
      const at = indices.get(drag.following.uid) ?? -1;
      if (at >= 0) pieces[at] = { ...pieces[at]!, free: drag.following.pose };
    }
    for (let followerIndex = 0; followerIndex < followers.length; followerIndex++) {
      const follower = followers[followerIndex]!;
      const at = indices.get(follower.uid) ?? -1;
      if (at >= 0) pieces[at] = { ...pieces[at]!, free: follower.pose };
    }
    return { ...track, pieces };
  }
  // 显示时同样固定镜像，保证预览、吸附计算与松手后的形状是同一块模块
  pieces[index] = { ...pieces[index], free: drag.pose, autoTurn: false, flip: drag.flip };
  if (drag.following) {
    const at = indices.get(drag.following.uid) ?? -1;
    if (at >= 0) pieces[at] = { ...pieces[at], free: drag.following.pose };
  }
  for (let followerIndex = 0; followerIndex < followers.length; followerIndex++) {
    const follower = followers[followerIndex]!;
    const at = indices.get(follower.uid) ?? -1;
    if (at >= 0) pieces[at] = { ...pieces[at], free: follower.pose };
  }
  return { ...track, pieces };
}

/** 把已缓存的拖动位姿一次性写回赛道：一次遍历、一次提交，避免多块拖动时反复全量 map。 */
function committedDragTrack(track: Track, drag: DragState): Track {
  const patches: Array<[string, PiecePatch]> = [];
  const groupFlips = drag.groupFlips;
  if (drag.groupPoses) {
    for (const [uid, pose] of drag.groupPoses) {
      const flip = groupFlips?.get(uid);
      patches.push([uid, { free: pose, autoTurn: false, ...(flip === undefined ? {} : { flip }) }]);
    }
  } else {
    patches.push([drag.uid, { free: drag.pose, autoTurn: false, flip: drag.flip }]);
  }
  if (drag.following) patches.push([drag.following.uid, { free: drag.following.pose }]);
  const dragFollowers = drag.followers ?? [];
  for (let followerIndex = 0; followerIndex < dragFollowers.length; followerIndex++) {
    const follower = dragFollowers[followerIndex]!;
    patches.push([follower.uid, { free: follower.pose }]);
  }
  return updatePieces(track, patches);
}

export type ColorMode = "family" | "height";

/** 赛道渲染器：当前唯一的内核为江门四驱联盟 */
export type RendererId = "jiangmen";

/** 编辑器的显示视图：2D 用来编辑，3D 是可自由环绕的 three.js 预览，canvas 默认固定视角、可切换自由视角 */
export type ViewMode = "2d" | "3d" | "canvas";

export type TurnMode = "auto" | "right" | "left";

/** 弯道的转向三态，按「自动 → 右 → 左」循环 */
export const TURN_MODES: TurnMode[] = ["auto", "right", "left"];

export const TURN_MODE_LABELS: Record<TurnMode, string> = { auto: "自动", right: "右", left: "左" };

/** 模块当前的转向模式 */
export function turnModeOf(piece: Piece): TurnMode {
  if (piece.autoTurn) return "auto";
  return piece.flip ? "right" : "left";
}

interface Viewport {
  width: number;
  height: number;
}

function safeMidpoint(first: number, second: number): number {
  if (first === Number.POSITIVE_INFINITY && second === Number.POSITIVE_INFINITY) return Number.MAX_VALUE;
  if (first === Number.NEGATIVE_INFINITY && second === Number.NEGATIVE_INFINITY) return -Number.MAX_VALUE;
  if (!Number.isFinite(first) || !Number.isFinite(second)) return 0;
  return first / 2 + second / 2;
}

/** 选区：连续区间 + 离散附加下标；anchor===head 且 extra 为空即单选 */
export interface Selection {
  anchor: number;
  head: number;
  /** Ctrl/⌘+点击加入的非连续下标，始终按升序去重且不含连续区间内的下标 */
  extra?: number[];
}

interface EditorState {
  track: Track;
  selectedUid: string | null;
  /** 连续多选区间，null 表示无选区；selectedUid 始终指向 head，保持旧调用兼容 */
  selection: Selection | null;
  camera: Camera;
  /** 画布的像素尺寸（CSS 像素） */
  viewport: Viewport;
  /** 是否显示网格 */
  showGrid: boolean;
  /** 网格间距（厘米），同时作为方向键轻推的默认步长 */
  gridStep: number;
  /** 是否显示难点说明（画布上的难点名称标签） */
  showLabels: boolean;
  /** 正在拖动的模块 */
  drag: DragState | null;
  /** 鼠标悬停的模块 */
  hoverUid: string | null;
  /** 画布配色：family 按模块家族，height 按路面高度 */
  colorMode: ColorMode;
  /** 当前视图：2d 编辑，3d 预览 */
  viewMode: ViewMode;
  /** Canvas 画法是否处于自由视角（拖动旋转、缩放、平移） */
  canvasFreeView: boolean;
  /** 多选模式：开启后点击即扩展选区、空白拖动即框选，无需按住 Shift（移动端友好） */
  multiSelectMode: boolean;
  /** 按住空格：画布临时进入滚轮平移模式 */
  spacePan: boolean;
  /** 内部剪贴板：复制的模块（不含 uid 复用） */
  clipboard: Piece[];
  /** 连续粘贴次数，用于自动错开位置 */
  clipboardPastes: number;
  /** 渲染器：江门四驱联盟 */
  rendererId: RendererId;
  setHover: (uid: string | null) => void;
  setColorMode: (mode: ColorMode) => void;
  setRendererId: (id: RendererId) => void;
  /** 客户端挂载后把旧版渲染器偏好迁移到唯一内核；首屏仍用默认值以避免 hydration 不匹配 */
  hydrateRendererId: () => void;
  setViewMode: (mode: ViewMode) => void;
  toggleCanvasFreeView: () => void;
  toggleMultiSelectMode: () => void;
  setSpacePan: (active: boolean) => void;
  /** 开始拖动模块 */
  beginDrag: (uid: string, world: { x: number; y: number }) => void;
  /** 拖动到某个世界坐标 */
  moveDrag: (world: { x: number; y: number }) => void;
  /** 松手：把当前位置写入赛道 */
  endDrag: () => void;
  setTrack: (track: Track) => void;
  /** 修改赛道名称 */
  rename: (name: string) => void;
  /** 已保存赛道的名称在数据库里被改动：同步当前与快照的名称，不触碰其他编辑状态 */
  renameSaved: (name: string) => void;
  /** 打开一条已保存的赛道：载入并记为「已保存」 */
  loadTrack: (track: Track) => void;
  /** 新建空画布赛道 */
  newTrack: () => void;
  /** 最近一次保存的赛道内容；track 与它相同时表示没有未保存的修改 */
  savedSnapshot: Track | null;
  /** 当前赛道是否已经存在于存储中（区分「已保存」「编辑中 · 未保存」「从未保存」） */
  persisted: boolean;
  /** 标记当前内容已保存。传入 track 时只在该版本仍未变化时才标记，避免异步保存期间的新编辑被误标为已保存 */
  markSaved: (savedTrack?: Track) => void;
  /** 标记当前内容尚未保存（例如已保存的那份被删除后） */
  markUnsaved: () => void;
  /** 草稿恢复：内容未保存，但对应的赛道已存在于存储中 */
  markUnsavedButPersisted: () => void;
  select: (uid: string | null) => void;
  /** Shift+点击：以当前 head 为锚点扩展/收缩连续选区 */
  selectRange: (uid: string) => void;
  /** Ctrl/⌘+点击：加入或移出选区，支持非连续多选 */
  toggleSelected: (uid: string) => void;
  /** 框选：选中世界坐标矩形内的所有模块（取连续区间，与当前选区模型一致） */
  selectBox: (rect: { x: number; y: number; w: number; h: number }) => void;
  /** 框选追加：mode 为 add 时并入选区，remove 时从选区移出 */
  selectBoxWithMode: (rect: { x: number; y: number; w: number; h: number }, mode: "replace" | "add" | "remove") => void;
  /** 全选赛道上的所有模块 */
  selectAll: () => void;
  /** 反选赛道上的所有模块 */
  invertSelection: () => void;
  /** 只保留指定下标的模块（可由右键菜单调用） */
  keepOnlySelected: () => void;
  /** 选中赛道上所有与当前选中项同型号的模块 */
  selectSameType: () => void;
  /** 按数组顺序选择上一个/下一个模块，用于键盘连续浏览 */
  selectRelative: (delta: number) => void;
    /** 把选区替换成指定下标的连续区间 */
    selectRangeByIndex: (anchor: number, head: number) => void;
  /** 聚焦到指定模块：选中并把画布相机平移到它的中心 */
  focusPiece: (index: number) => void;
  /** 把画布缩放并居中到当前选区（单选/多选均可） */
  focusSelection: () => void;
  focusPieceByIndex: (index: number) => void;
  /** 当前选区覆盖的模块下标（升序，含离散选择） */
  selectedIndices: () => number[];
  /** 整体旋转选区内的模块 */
  rotateSelection: (delta: number) => void;
  /** 按屏幕方向轻推选区（厘米）：方向键移动 1cm，Shift+方向键移动 10cm */
  nudgeSelection: (dx: number, dy: number) => void;
  /** 复制选区：在选区之后插入副本并选中副本 */
  duplicateSelected: () => void;
  /** 内部剪贴板：复制选区中的模块（含属性与位姿） */
  copySelection: () => void;
  /** 粘贴剪贴板：在当前选中模块之后插入，连续粘贴自动错开避免重叠 */
  pasteClipboard: () => void;
  setCamera: (camera: Camera) => void;
  setViewport: (width: number, height: number) => void;
  toggleGrid: () => void;
  setGridStep: (step: number) => void;
  /** 循环切换网格步长：正数前进一步，负数后退一步，到两端后回绕。 */
  cycleGridStep: (direction: 1 | -1) => void;
  toggleLabels: () => void;
  /** 让整条赛道适应窗口 */
  fitToView: () => void;
  /** 以画布中心为基准缩放，factor 大于 1 为放大 */
  zoomBy: (factor: number) => void;

  /** 添加模块：插在选中模块后面，没有选中项时追加到末尾；新模块成为选中项 */
  addPiece: (defId: string, partial?: Partial<Piece>) => void;
  /** 把模块放到画布指定世界坐标；可指定插入到某模块前/后，用于从零件库拖拽落件 */
  addPieceAt: (
    defId: string,
    point: { x: number; y: number },
    options?: { beforeUid?: string | null; afterUid?: string | null; heading?: number },
  ) => void;
  /** 删除选中模块（含起点） */
  removeSelected: () => void;
  /** 选中模块入口处的附加转角，delta 为正数逆旋、负数顺旋 */
  rotateSelected: (delta: number) => void;
    /** 把选中模块的入口附加转角设成精确值 */
    setSelectedTurn: (turn: number) => void;
  /** 整条赛道绕起点旋转，delta 为正数逆旋、负数顺旋 */
  rotateTrack: (delta: number) => void;
  /** 规整自由位姿的浮点误差；数值真的变化时才换引用让布局缓存失效，不进入撤销历史 */
  rebuildLayout: () => void;
  /** 自动对齐近而未接的自由摆放模块，返回修复处数 */
  autoAlign: () => number;
  /** 左右镜像选中模块 */
  toggleFlipSelected: () => void;
  /** 反接选中模块：坡道正接上坡、反接下坡 */
  toggleReverseSelected: () => void;
  /** 弯道的转向：auto 由编辑器决定，right / left 手动指定 */
  setTurnMode: (mode: TurnMode) => void;
  /** 清空赛道，回到空画布 */
  clear: () => void;
  /** 撤销与重做只针对赛道内容；视图变化不进入历史 */
  undo: () => void;
  redo: () => void;
}

/**
 * 只有 track 进入撤销历史：选中项、相机、画布尺寸的变化都不算一步操作。
 */
export const useEditorStore = create<EditorState>()(
  temporal(
    (set, get) => ({
      track: defaultTrack(),
      selectedUid: null,
      selection: null,
      camera: { scale: 1, x: 0, y: 0 },
      viewport: { width: 0, height: 0 },
      showGrid: true,
      gridStep: 10,
      showLabels: true,
      savedSnapshot: null,
      persisted: false,
      drag: null,
      hoverUid: null,
      colorMode: DEFAULT_COLOR_MODE,
      viewMode: "2d",
      canvasFreeView: false,
      multiSelectMode: false,
      spacePan: false,
      clipboard: [],
      clipboardPastes: 0,
      rendererId: DEFAULT_RENDERER_ID,

      setHover: (uid) => {
        if (get().hoverUid !== uid) set({ hoverUid: uid });
      },
      setColorMode: (colorMode) => {
        if (colorMode !== "family" && colorMode !== "height") return;
        if (get().colorMode !== colorMode) set({ colorMode });
      },
      setRendererId: (rendererId) => {
        if (get().rendererId === rendererId) return;
        if (typeof window !== "undefined") writeRendererId(rendererId);
        set({ rendererId });
      },
      hydrateRendererId: () => {
        const saved = readRendererId();
        if (get().rendererId !== saved) set({ rendererId: saved });
      },
      setViewMode: (viewMode) => {
        if (viewMode !== "2d" && viewMode !== "3d" && viewMode !== "canvas") return;
        if (get().viewMode !== viewMode) set({ viewMode });
      },
      toggleCanvasFreeView: () => set((state) => ({ canvasFreeView: !state.canvasFreeView })),
      toggleMultiSelectMode: () => set((state) => ({ multiSelectMode: !state.multiSelectMode })),
      setSpacePan: (active) => {
        if (typeof active !== "boolean" || get().spacePan === active) return;
        set({ spacePan: active });
      },

      beginDrag: (uid, world) => {
        // 按下坐标来自外部指针事件；非有限值会污染 origin，使后续每次位移与松手落盘位姿变成 NaN。
        // 与 moveDrag 一致，无法可靠换算时拒绝这次按下，保留上一次有效拖拽状态。
        if (!world || !Number.isFinite(world.x) || !Number.isFinite(world.y)) return;
        const { track, selection } = get();
        const layout = buildLayout(track);
        const index = trackPieceIndex(track).get(uid) ?? -1;
        const piece = layout.pieces[index];
        if (!piece?.def) return;
        const start = freePoseFromLayout(piece);

        // 多选：被拖模块在选区内且选区 > 1 时，整组一起移动
        const selectedIdx = selectedIndicesOf(track, selection, uid);
        if (selectedIdx.length > 1) {
          const groupOrigins = new Map<string, FreePose>();
          const groupFlips = new Map<string, boolean>();
          for (let selectedIndex = 0; selectedIndex < selectedIdx.length; selectedIndex++) {
            const i = selectedIdx[selectedIndex]!;
            const p = layout.pieces[i]!;
            groupOrigins.set(p.piece.uid, freePoseFromLayout(p));
            // 每个弯道都要固定自己按下时解析出的镜像，不能统一用主拖模块的 flip
            groupFlips.set(p.piece.uid, p.flip);
          }
          // 非连续选区里，每个选中模块后面紧邻的未选中模块都可能被顺序拼接带动；
          // 拖整组时先把这些下游模块固定在按下时的位置，避免选区间隙的模块跟着跑。
          const selectedSet = new Set(selectedIdx);
          const followers: NonNullable<DragState["followers"]> = [];
          for (let selectedIndex = 0; selectedIndex < selectedIdx.length; selectedIndex++) {
            const i = selectedIdx[selectedIndex]!;
            const nextIndex = i + 1;
            const nextPiece = layout.pieces[nextIndex];
            if (!selectedSet.has(nextIndex) && nextPiece?.def && !nextPiece.piece.free) {
              followers.push({ uid: nextPiece.piece.uid, pose: freePoseFromLayout(nextPiece) });
            }
          }
          set({ drag: { uid, start, flip: piece.flip, origin: world, pose: start, target: null, targets: [], hints: [], groupOrigins, groupFlips, followers, layout, pieceIndex: index } });
          return;
        }

        // 后续模块原本接在被拖模块上，先记下它的位置，拖动时一并固定，只移动选中的模块
        const next = layout.pieces[index + 1];
        const following = next?.def && !next.piece.free ? { uid: next.piece.uid, pose: freePoseFromLayout(next) } : undefined;
        const selectedIndex = index;
        set({
          drag: { uid, start, flip: piece.flip, origin: world, pose: start, target: null, targets: [], hints: [], following, layout, pieceIndex: index },
          selectedUid: uid,
          selection: selectedIndex >= 0 ? { anchor: selectedIndex, head: selectedIndex } : null,
        });
      },

      moveDrag: (world) => {
        const drag = get().drag;
        if (!drag) return;
        if (!world || typeof world !== "object") return;
        // 指针坐标来自外部事件/持久化回放；非有限值会让整组平移位姿和松手后的赛道变成 NaN/Infinity。
        // 无法可靠换算时忽略这一帧，保留上一次有效拖拽位姿。
        if (!Number.isFinite(world.x) || !Number.isFinite(world.y)) return;
        // 多选整组拖动：按指针位移平移所有选中模块，落盘 pose 供 endDrag 使用
        if (drag.groupOrigins) {
          const dx = world.x - drag.origin.x;
          const dy = world.y - drag.origin.y;
          const origins = drag.groupOrigins;
          const moved = new Map<string, FreePose>();
          for (const [uid, pose] of origins) moved.set(uid, { ...pose, x: pose.x + dx, y: pose.y + dy });
          set({ drag: { ...drag, pose: moved.get(drag.uid) ?? drag.pose, groupPoses: moved } });
          return;
        }
        // 复用按下时的布局：拖拽期间其它模块不动，吸附只需要这份静态数据
        const layout = drag.layout;
        const piece = drag.pieceIndex !== undefined ? layout.pieces[drag.pieceIndex] : layout.pieces.find((p) => p.piece.uid === drag.uid);
        if (!piece?.def) return;
        // 先按指针移动的位移摆出一个未吸附的位置，再让吸附决定最终位置
        const entry = {
          ...piece.entry,
          x: drag.start.x + (world.x - drag.origin.x),
          y: drag.start.y + (world.y - drag.origin.y),
        };
        // 吸附只需要出口位姿；advance 与 samplePiece 的 exit 同源，省去逐帧全量采样。
        const exit = advance(entry, piece.def, drag.flip, piece.piece.reverse);
        const snap = snapFreePose(layout, {
          index: piece.index,
          turn: piece.piece.turn,
          entry,
          exit,
        }, get().gridStep);
        set({ drag: { ...drag, pose: snap.pose, target: snap.target ?? null, targets: snap.targets, hints: snap.hints } });
      },

      endDrag: () => {
        const drag = get().drag;
        if (!drag) return;
        set({ drag: null, track: committedDragTrack(get().track, drag) });
      },

      setTrack: (track) => {
        // 外部载入的赛道（导入、草稿恢复）都是未保存内容，必须清掉旧快照，
        // 否则会沿用上一条赛道的「已保存」状态。
        set({ track, selectedUid: null, selection: null, drag: null, hoverUid: null, savedSnapshot: null, persisted: false, clipboardPastes: 0 });
        // 赛道是一次全新载入，撤销不能跳回上一条赛道
        clearHistory();
      },

      rename: (name) => {
        const trimmed = sanitizeTrackName(name);
        if (!trimmed || trimmed === get().track.name) return;
        // 改名与其它编辑一致推进 updatedAt：草稿恢复靠它区分「已保存」与「改名未保存」，
        // 不更新会让草稿被误判成已保存而丢弃（见 use-track-persistence 的草稿判定）。
        set({ track: { ...get().track, name: trimmed, updatedAt: new Date().toISOString() } });
      },

      renameSaved: (name) => {
        const trimmed = sanitizeTrackName(name);
        if (!trimmed) return;
        const { track, savedSnapshot } = get();
        // 无未保存编辑时 track 与快照是同一个引用：重命名后必须继续共享同一对象，
        // 否则顶栏会误报「未保存」，草稿订阅也会写一份多余的草稿。
        if (track === savedSnapshot) {
          const renamed = { ...track, name: trimmed };
          set({ track: renamed, savedSnapshot: renamed });
          return;
        }
        set({
          track: { ...track, name: trimmed },
          // 快照可能不存在（从未保存），此时不要凭空造一个快照，否则会误报「已保存」
          savedSnapshot: savedSnapshot ? { ...savedSnapshot, name: trimmed } : null,
        });
      },

      loadTrack: (track) => {
        set({ track, selectedUid: null, selection: null, drag: null, hoverUid: null, savedSnapshot: track, persisted: true, clipboardPastes: 0 });
        clearHistory();
      },

      newTrack: () => {
        const track = createTrack();
        // 新赛道内容是干净的，但还没有保存过
        set({ track, selectedUid: null, selection: null, drag: null, hoverUid: null, savedSnapshot: track, persisted: false, clipboardPastes: 0 });
        clearHistory();
      },

      markSaved: (savedTrack) => {
        const current = get().track;
        // 保存是异步的；期间用户可能继续编辑，此时不能把新内容标记为已保存
        if (savedTrack && current !== savedTrack) return;
        if (get().savedSnapshot === current && get().persisted) return;
        set({ savedSnapshot: current, persisted: true });
      },
      markUnsaved: () => {
        if (get().persisted) set({ persisted: false });
      },
      markUnsavedButPersisted: () => {
        if (!get().persisted) set({ persisted: true });
      },
      select: (uid) => {
        const state = get();
        if (!uid) {
          if (state.selectedUid !== null || state.selection !== null) set({ selectedUid: null, selection: null });
          return;
        }
        const index = trackPieceIndex(state.track).get(uid) ?? -1;
        // uid 可能来自已删除模块或外部持久化状态；不在赛道里就按清空选中处理，
        // 不留下幽灵锚点让后续 addPiece 等锚点操作静默失败。
        if (index < 0) {
          if (state.selectedUid !== null || state.selection !== null) set({ selectedUid: null, selection: null });
          return;
        }
        const selection = { anchor: index, head: index };
        if (
          state.selectedUid === uid
          && state.selection?.anchor === selection.anchor
          && state.selection?.head === selection.head
          && (state.selection?.extra?.length ?? 0) === 0
        ) return;
        set({ selectedUid: uid, selection });
      },

      toggleSelected: (uid) => {
        const { track, selection } = get();
        const index = trackPieceIndex(track).get(uid) ?? -1;
        if (index < 0) return;
        if (!selection) {
          set({ selectedUid: uid, selection: { anchor: index, head: index } });
          return;
        }
        // 选区可能来自未净化的持久化状态：extra 里混入越界/非整数下标时，
        // 下面把它当作合法 piece 下标读取 .uid 会抛错，或让 collapse 后的选区指向错误模块。
        const last = track.pieces.length - 1;
        const rawExtra = Array.isArray(selection.extra) ? selection.extra : [];
        const extra = rawExtra.filter((value) => Number.isInteger(value) && value >= 0 && value <= last);
        const from = Math.min(selection.anchor, selection.head);
        const to = Math.max(selection.anchor, selection.head);
        const inRange = index >= from && index <= to;
        if (inRange) {
          // 点在连续区间内：只收缩连续区间时保留区间外的离散选择
          if (from === to) {
            // 取消单选主项时，离散选择仍是有效选区，不能一并清空
            if (extra.length > 0) {
              set({ selectedUid: track.pieces[extra[0]!]!.uid, selection: { anchor: extra[0]!, head: extra[0]!, extra: extra.slice(1) } });
            } else {
              set({ selectedUid: null, selection: null });
            }
            return;
          }
          if (index !== from && index !== to) {
            const remaining = get().selectedIndices().filter((value) => value !== index);
            if (remaining.length === 0) {
              set({ selectedUid: null, selection: null });
              return;
            }
            const nextSelection = selectionFromIndices(remaining, track.pieces.length);
            set({
              selectedUid: track.pieces[nextSelection.head]!.uid,
              selection: nextSelection,
            });
            return;
          }
          const nextFrom = index === from ? from + 1 : from;
          const nextTo = index === to ? to - 1 : to;
          const nextSelection = nextFrom <= nextTo
            ? { anchor: nextFrom, head: nextTo, extra }
            : extra.length > 0
              ? { anchor: extra[0]!, head: extra[0]!, extra: extra.slice(1) }
              : null;
          set({
            selectedUid: nextSelection ? track.pieces[nextSelection.head]!.uid : null,
            selection: nextSelection,
          });
          return;
        }
        const hasExtra = extra.includes(index);
        const nextExtra = hasExtra ? extra.filter((value) => value !== index) : [...extra, index].sort((a, b) => a - b);
        set({
          selectedUid: hasExtra ? track.pieces[selection.head]!.uid : uid,
          selection: { ...selection, extra: nextExtra },
        });
      },

      selectRange: (uid) => {
        const { track, selection } = get();
        const indices = trackPieceIndex(track);
        const index = indices.get(uid) ?? -1;
        if (index < 0) return;
        // 已有选区时以原锚点扩展；否则以当前选中项为锚点
        const selectedUid = get().selectedUid;
        const anchor = selection?.anchor ?? (selectedUid ? indices.get(selectedUid) ?? -1 : -1);
        const start = anchor >= 0 ? anchor : index;
        set({ selection: { anchor: start, head: index }, selectedUid: uid });
      },

      selectBox: (rect) => {
        get().selectBoxWithMode(rect, "replace");
      },

      selectBoxWithMode: (rect, mode) => {
        if (!rect || typeof rect !== "object") return;
        if (!Number.isFinite(rect.x) || !Number.isFinite(rect.y) || !Number.isFinite(rect.w) || !Number.isFinite(rect.h)) return;
        // 拖拽框可以从右下往左上拉，宽高为负；先归一化成最小/最大坐标，
        // 否则负尺寸的区域永远命中不到模块，框选看似失效。
        const minX = rect.w < 0 ? rect.x + rect.w : rect.x;
        const minY = rect.h < 0 ? rect.y + rect.h : rect.y;
        const positiveX = rect.w < 0 ? rect.x : rect.x + rect.w;
        const positiveY = rect.h < 0 ? rect.y : rect.y + rect.h;
        const maxX = rect.w < 0 ? positiveX + -rect.w : positiveX;
        const maxY = rect.h < 0 ? positiveY + -rect.h : positiveY;
        if (!Number.isFinite(minX) || !Number.isFinite(maxX) || !Number.isFinite(minY) || !Number.isFinite(maxY)) return;
        const { track } = get();
        const layout = buildLayout(track);
        // layout.pieces 按下标升序构建，filter 保序，命中下标天然有序，无需再排序。
        const hitIndices: number[] = [];
        for (let pieceIndex = 0; pieceIndex < layout.pieces.length; pieceIndex++) {
          const p = layout.pieces[pieceIndex]!;
          if (
            p.def &&
            p.bounds.maxX >= minX &&
            p.bounds.minX <= maxX &&
            p.bounds.maxY >= minY &&
            p.bounds.minY <= maxY
          ) hitIndices.push(p.index);
        }
        if (mode === "replace") {
          if (hitIndices.length === 0) {
            set({ selection: null, selectedUid: null });
            return;
          }
          const selection = selectionFromIndices(hitIndices, track.pieces.length);
          set({ selection, selectedUid: track.pieces[selection.head]!.uid });
          return;
        }
        if (hitIndices.length === 0) return;
        const current = new Set(get().selectedIndices());
        for (let hitIndex = 0; hitIndex < hitIndices.length; hitIndex++) {
          const index = hitIndices[hitIndex]!;
          if (mode === "add") current.add(index);
          else current.delete(index);
        }
        const indices = [...current].sort((a, b) => a - b);
        if (indices.length === 0) {
          set({ selection: null, selectedUid: null });
          return;
        }
        const selection = selectionFromIndices(indices, track.pieces.length);
        set({ selection, selectedUid: track.pieces[selection.head]!.uid });
      },

      selectAll: () => {
        const { track } = get();
        if (track.pieces.length === 0) return;
        set({ selection: { anchor: 0, head: track.pieces.length - 1 }, selectedUid: track.pieces[track.pieces.length - 1]!.uid });
      },

      invertSelection: () => {
        const { track } = get();
        if (track.pieces.length === 0) return;
        const selected = new Set(get().selectedIndices());
        const indices: number[] = [];
        for (let index = 0; index < track.pieces.length; index++) {
          if (!selected.has(index)) indices.push(index);
        }
        if (indices.length === 0) {
          set({ selection: null, selectedUid: null });
          return;
        }
        const selection = selectionFromIndices(indices, track.pieces.length);
        set({ selection, selectedUid: track.pieces[selection.head]!.uid });
      },

      keepOnlySelected: () => {
        const indices = get().selectedIndices();
        if (indices.length === 0) return;
        const selection = selectionFromIndices(indices, get().track.pieces.length);
        set({ selection, selectedUid: get().track.pieces[selection.head]!.uid });
      },

      selectSameType: () => {
        const { track, selectedUid } = get();
        const current = selectedUid ? track.pieces.find((piece) => piece.uid === selectedUid) : null;
        if (!current) return;
        const indices: number[] = [];
        for (let index = 0; index < track.pieces.length; index++) {
          if (track.pieces[index]!.defId === current.defId) indices.push(index);
        }
        if (indices.length === 0) return;
        const selection = selectionFromIndices(indices, get().track.pieces.length);
        set({ selection, selectedUid: current.uid });
      },

      selectRelative: (delta) => {
        const { track, selection } = get();
        if (track.pieces.length === 0) return;
        // Ctrl/⌘ 多选时 selectedUid 才是当前主选中项；连续区间的 head 可能停在更早的模块上。
        // 方向键必须从用户正在操作的模块出发，否则会跳到与高亮主项不符的位置。
        const selectedIndex = track.pieces.findIndex((piece) => piece.uid === get().selectedUid);
        const head = selectedIndex >= 0 ? selectedIndex : selection?.head ?? -1;
        const safeHead = clampPieceIndex(head, track.pieces.length);
        const safeDelta = Number.isFinite(delta) ? Math.round(delta) : 0;
        const next = clampPieceIndex(safeHead + safeDelta, track.pieces.length);
        // 多选时方向键扩展当前高亮区间；否则只把单选光标移到目标模块。
        const anchor = selection && get().selectedIndices().length > 1 ? selection.anchor : next;
        set({ selectedUid: track.pieces[next]!.uid, selection: { anchor, head: next } });
      },

      selectRangeByIndex: (anchor, head) => {
        const { track } = get();
        if (track.pieces.length === 0) return;
        const safeAnchor = clampPieceIndex(anchor, track.pieces.length);
        const safeHead = clampPieceIndex(head, track.pieces.length);
        set({
          selectedUid: track.pieces[safeHead]!.uid,
          selection: { anchor: safeAnchor, head: safeHead },
        });
      },

      focusPiece: (index) => {
        const { track, viewport, camera } = get();
        const piece = buildLayout(track).pieces[index];
        if (!piece || viewport.width === 0 || viewport.height === 0) return;
        set({
          selectedUid: piece.piece.uid,
          selection: { anchor: index, head: index },
          camera: {
            ...camera,
            x: safeMidpoint(piece.entry.x, piece.exit.x),
            y: safeMidpoint(piece.entry.y, piece.exit.y),
          },
        });
      },

      focusSelection: () => {
        const { viewport } = get();
        if (viewport.width === 0 || viewport.height === 0) return;
        const indices = get().selectedIndices();
        if (indices.length === 0) return;
        const pieces = buildLayout(get().track).pieces;
        const selected = new Set(indices);
        let minX = Infinity;
        let maxX = -Infinity;
        let minY = Infinity;
        let maxY = -Infinity;
        for (let index = 0; index < pieces.length; index++) {
          if (!selected.has(index)) continue;
          const bounds = pieces[index]!.bounds;
          // 布局可能来自未净化的缓存；损坏的包围盒读取 minX 会抛 TypeError，
          // 与 pickPiece 的口径一致：跳过坏包围盒，其余选中模块仍可参与取景。
          if (!bounds || typeof bounds !== "object"
            || !Number.isFinite(bounds.minX) || !Number.isFinite(bounds.maxX)
            || !Number.isFinite(bounds.minY) || !Number.isFinite(bounds.maxY)) continue;
          minX = Math.min(minX, bounds.minX);
          maxX = Math.max(maxX, bounds.maxX);
          minY = Math.min(minY, bounds.minY);
          maxY = Math.max(maxY, bounds.maxY);
        }
        if (!Number.isFinite(minX)) return;
        const merged = { minX, maxX, minY, maxY };
        set({ camera: fitCamera(merged, viewport.width, viewport.height, 80, 2.5) });
      },

      focusPieceByIndex: (index) => {
        const { track, viewport } = get();
        if (viewport.width === 0 || viewport.height === 0) return;
        if (!Number.isInteger(index)) return;
        const targetIndex = index < 0 ? track.pieces.length + index : index;
        const target = track.pieces[targetIndex];
        if (!target) return;
        const layout = buildLayout(track).pieces[targetIndex];
        if (!layout) return;
        set({
          selectedUid: target.uid,
          selection: { anchor: targetIndex, head: targetIndex },
          camera: fitCamera(layout.bounds, viewport.width, viewport.height, 80, 2.5),
        });
      },

      selectedIndices: () => {
        const { selection, track } = get();
        if (!selection) {
          const index = track.pieces.findIndex((piece) => piece.uid === get().selectedUid);
          return index >= 0 ? [index] : [];
        }
        const last = track.pieces.length - 1;
        if (last < 0) return [];
        // 选区端点/额外下标可能来自未净化的持久化数据；非有限或小数下标会让整数循环落空，
        // 或者在 selectedUids 中读到 undefined 后抛错。先钳制成合法整数。
        const safeIndex = (value: number): number => Number.isFinite(value)
          ? Math.max(0, Math.min(last, Math.round(value)))
          : value === Number.POSITIVE_INFINITY ? last : 0;
        const anchor = safeIndex(selection.anchor);
        const head = safeIndex(selection.head);
        const from = Math.min(anchor, head);
        const to = Math.max(anchor, head);
        const lo = Math.max(0, from);
        const hi = Math.min(last, to);
        const indices: number[] = [];
        for (let index = lo; index <= hi; index++) indices.push(index);
        const seen = new Set<number>(indices);
        const extraIndices = Array.isArray(selection.extra) ? selection.extra : [];
        for (let extraPosition = 0; extraPosition < extraIndices.length; extraPosition++) {
          const index = extraIndices[extraPosition]!;
          if (!Number.isFinite(index)) continue;
          const safe = safeIndex(index);
          if (!seen.has(safe)) {
            seen.add(safe);
            indices.push(safe);
          }
        }
        return indices.sort((a, b) => a - b);
      },

      rotateSelection: (delta) => {
        finishDragOfSelected(get);
        const indices = get().selectedIndices();
        if (indices.length === 0) return;
        const uids = selectedUidsFromIndices(get().track, indices);
        set({ track: rotatePieces(get().track, uids, delta) });
      },

      nudgeSelection: (dx, dy) => {
        if (!Number.isFinite(dx) || !Number.isFinite(dy) || (dx === 0 && dy === 0)) return;
        finishDragOfSelected(get);
        const indices = get().selectedIndices();
        if (indices.length === 0) return;
        const uids = selectedUidsFromIndices(get().track, indices);
        const currentTrack = get().track;
        const now = Date.now();
        const continuing = editBatch !== null
          && editBatch.track === currentTrack
          && isContinuingEdit("nudge", `${dx},${dy}`, now);
        if (!continuing) {
          endEditBatch();
          set({ track: translatePieces(currentTrack, uids, dx, dy) });
          editBatch = { startedAt: now, kind: "nudge", delta: `${dx},${dy}`, track: get().track };
          return;
        }
        const history = useEditorStore.temporal.getState();
        history.pause();
        set({ track: translatePieces(get().track, uids, dx, dy) });
        history.resume();
        extendEditBatch("nudge", `${dx},${dy}`, get().track, now);
      },

      duplicateSelected: () => {
        finishDragOfSelected(get);
        const indices = get().selectedIndices();
        if (indices.length === 0) return;
        const uids = selectedUidsFromIndices(get().track, indices);
        const result = duplicatePieces(get().track, uids);
        if (!result) return;
        const resultIndices = trackPieceIndex(result.track);
        const first = resultIndices.get(result.newUids[0]!) ?? -1;
        const last = resultIndices.get(result.newUids[result.newUids.length - 1]!) ?? -1;
        const contiguous = result.newUids.length === last - first + 1;
        set({
          track: result.track,
          selection: first >= 0 && last >= 0
            ? contiguous
              ? { anchor: first, head: last }
              : { anchor: first, head: first, extra: indices.slice(1).map((_, offset) => first + offset + 1) }
            : null,
          selectedUid: result.newUids[result.newUids.length - 1] ?? null,
        });
      },

      copySelection: () => {
        // 拖拽中复制时先落盘当前位姿，剪贴板才与用户看到的预览一致
        finishDragOfSelected(get);
        const { track } = get();
        const indices = get().selectedIndices();
        if (indices.length === 0) return;
        set({
          clipboard: indices.map((index) => ({ ...track.pieces[index]!, free: track.pieces[index]!.free ? { ...track.pieces[index]!.free } : undefined })),
          clipboardPastes: 0,
        });
      },

      pasteClipboard: () => {
        finishDragOfSelected(get);
        const clipboard = get().clipboard;
        if (clipboard.length === 0) return;
        const { track, selectedUid } = get();
        // selectedUid 可能指向已删除模块；此时按无锚点追加到末尾，
        // 否则 pastePieces 找不到锚点会返回 null，让本次粘贴静默失败。
        const afterUid = selectedUid && trackPieceIndex(track).has(selectedUid) ? selectedUid : null;
        // 每次粘贴都整体错开一个模块宽度：第一次也不与源模块重叠，后续逐次累加
        const pastedCount = get().clipboardPastes;
        const offset = (pastedCount + 1) * 20;
        const shifted = clipboard.map((piece) => ({
          ...piece,
          free: piece.free ? { ...piece.free, x: piece.free.x + offset, y: piece.free.y - offset } : undefined,
        }));
        const result = pastePieces(track, shifted, afterUid);
        if (!result) return;
        const resultIndices = trackPieceIndex(result.track);
        const first = resultIndices.get(result.pieces[0]!.uid) ?? -1;
        const last = resultIndices.get(result.pieces[result.pieces.length - 1]!.uid) ?? -1;
        set({
          track: result.track,
          clipboardPastes: pastedCount + 1,
          selection: first >= 0 && last >= 0 ? { anchor: first, head: last } : null,
          selectedUid: result.pieces[result.pieces.length - 1]!.uid,
        });
      },

      setCamera: (camera) => {
        // 相机可能来自外部持久化/回放；缺失容器时读字段会抛 TypeError，
        // 与字段非有限一致直接忽略这次设置。
        if (!camera || typeof camera !== "object") return;
        // scale<=0 会让 screenToWorld 除零/反号、zoomCamera 算出无穷中心；与 NaN 一样拒绝。
        if (!Number.isFinite(camera.scale) || camera.scale <= 0 || !Number.isFinite(camera.x) || !Number.isFinite(camera.y)) return;
        if (get().camera !== camera) set({ camera });
      },
      toggleGrid: () => set((state) => ({ showGrid: !state.showGrid })),
      setGridStep: (step) => {
        const next = normalizeGridStep(step);
        if (get().gridStep !== next) set({ gridStep: next });
      },
      cycleGridStep: (direction) => {
        if (direction !== 1 && direction !== -1) return;
        const current = GRID_STEPS.findIndex((value) => value === get().gridStep);
        const from = current >= 0 ? current : GRID_STEPS.indexOf(10);
        const next = GRID_STEPS[(from + direction + GRID_STEPS.length) % GRID_STEPS.length]!;
        if (get().gridStep !== next) set({ gridStep: next });
      },
      toggleLabels: () => set((state) => ({ showLabels: !state.showLabels })),
      setViewport: (width, height) => {
        if (!Number.isFinite(width) || !Number.isFinite(height) || width < 0 || height < 0) return;
        const prev = get().viewport;
        if (prev.width === width && prev.height === height) return;
        set({ viewport: { width, height } });
      },

      fitToView: () => {
        const { viewport, track } = get();
        if (viewport.width === 0 || viewport.height === 0) return;
        const bounds = buildLayout(track).stats.bounds;
        // 空画布或只有一块模块时把视图控制在 1:1 附近，方便看清并继续添加模块
        const maxScale = track.pieces.length <= 1 ? 1 : undefined;
        set({ camera: fitCamera(bounds, viewport.width, viewport.height, 32, maxScale) });
      },

      zoomBy: (factor) => {
        if (!Number.isFinite(factor) || factor <= 0) return;
        const { camera, viewport } = get();
        if (viewport.width === 0 || viewport.height === 0) return;
        const center = { x: viewport.width / 2, y: viewport.height / 2 };
        set({ camera: zoomCamera(camera, factor, center, viewport) });
      },

      addPiece: (defId, partial = {}) => {
        const { track, selectedUid } = get();
        // 选中项可能指向已删除模块（幽灵锚点）；此时按无锚点追加到末尾，
        // 否则 insertPiece 找不到锚点会返回 null，让本次添加静默失败。
        const anchorUid = selectedUid && trackPieceIndex(track).has(selectedUid) ? selectedUid : null;
        // 新加入的弯道默认自动转向，用户可以在工具栏里改成固定向左或向右
        const def = getPieceDef(defId);
        const auto = def && isTurningPath(def.path) ? { autoTurn: true } : {};
        // 往选中模块「没有连接的那一边」加：前端空、后端连 → 插前端；前端连、后端空 → 插后端。
        // 「前端/后端」按赛道行进方向，不看数组顺序。两端状态不明时默认后端。
        let where: "before" | "after" = "after";
        let freePose: FreePose | undefined;
        if (anchorUid) {
          const layout = buildLayout(track);
          const index = trackPieceIndex(track).get(anchorUid) ?? -1;
          const entryConnected = index >= 0 && isPortConnected(layout.pieces, index, "entry");
          const exitConnected = index >= 0 && isPortConnected(layout.pieces, index, "exit");
          // 首件（通常是起点）前端没有意义，插到它前面会破坏起点作为第一块的约定；
          // 只有「前端确实没连、后端确实连着」才补到前端，避免单点误判把新模块塞到前面。
          if (index > 0 && !entryConnected && exitConnected) {
            where = "before";
            // 新模块插到前面后，必须把它的出口对准选中模块的入口才能真正接上。
            // 选中模块可能是自由摆放（不在数组前一个的出口上），仅靠数组顺序不够。
            const target = layout.pieces[index]!.entry;
            if (def) {
              const flip = partial.flip ?? false;
              const reverse = partial.reverse ?? false;
              // 先求模块自身从入口到出口的局部位移与转角，再反推入口位姿
              const probe = advance({ x: 0, y: 0, heading: 0, z: 0, roll: 0 }, def, flip, reverse);
              const desiredHeading = target.heading - probe.heading;
              const [dx, dy] = rotate(probe.x, probe.y, desiredHeading);
              freePose = { x: target.x - dx, y: target.y - dy, heading: normalizeAngle(desiredHeading) };
            }
          }
        }
        // 插到前端时 freePose 是按固定 flip 反推的；弯道默认 autoTurn 会在布局时重新选边，
        // 一旦翻面出口就偏离选中模块入口，接缝断开。此时写死反推所用的 flip 并退出自动转向。
        const piecePartial: Partial<Piece> = { ...auto, ...partial };
        if (freePose && partial.free === undefined) {
          piecePartial.free = freePose;
          piecePartial.autoTurn = false;
          piecePartial.flip = partial.flip ?? false;
        }
        const result = insertPiece(track, defId, anchorUid, piecePartial, {}, where);
        if (!result) return;
        // 插到前端会让旧选区下标整体偏移；按新 uid 重新定位，避免 selectedUid 与 selection 指向不同模块
        const addedIndex = result.track.pieces.findIndex((piece) => piece.uid === result.piece.uid);
        set({
          track: result.track,
          selectedUid: result.piece.uid,
          selection: addedIndex >= 0 ? { anchor: addedIndex, head: addedIndex } : null,
        });
      },

      addPieceAt: (defId, point, options = {}) => {
        // 落点与选项来自外部拖放回调；缺失容器时读字段会抛 TypeError。
        // 落点非法时取消落件，选项非法时回退默认，与字段非有限/缺省口径一致。
        if (!point || typeof point !== "object") return;
        if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) return;
        const safeOptions = options && typeof options === "object" ? options : {};
        if (safeOptions.heading !== undefined && !Number.isFinite(safeOptions.heading)) return;
        const { track } = get();
        const def = getPieceDef(defId);
        if (!def) return;
        const auto = isTurningPath(def.path) ? { autoTurn: true } : {};
        const free = {
          x: point.x,
          y: point.y,
          heading: normalizeAngle(safeOptions.heading ?? 0),
        };
        const partial: Partial<Piece> = { ...auto, free };
        const afterUid = safeOptions.afterUid ?? null;
        const result = safeOptions.beforeUid
          ? insertPiece(track, defId, safeOptions.beforeUid, partial, {}, "before")
          : insertPiece(track, defId, afterUid, partial);
        if (!result) return;
        const addedIndex = result.track.pieces.findIndex((piece) => piece.uid === result.piece.uid);
        set({
          track: result.track,
          selectedUid: result.piece.uid,
          selection: addedIndex >= 0 ? { anchor: addedIndex, head: addedIndex } : null,
        });
      },

      removeSelected: () => {
        const { track, selectedUid } = get();
        if (!selectedUid) return;
        // 多选：删除整个选区；单选：保持原逻辑
        const indices = get().selectedIndices();
        const removedUids = selectedUidsFromIndices(track, indices);
        if (removedUids.size > 0) {
          deletedSelection = {
            track,
            uids: track.pieces.filter((piece) => removedUids.has(piece.uid)).map((piece) => piece.uid),
          };
        }
        const nextTrack = indices.length > 1
          ? removePieces(track, selectedUidsFromIndices(track, indices))
          : removePiece(track, selectedUid);
        // 被删的模块可能正在拖拽，删除后 drag 必须一起清掉
        set({ track: nextTrack, selectedUid: null, selection: null, drag: null });
      },

      rotateSelected: (delta) => {
        if (!delta) return;
        finishDragOfSelected(get);
        const { track, selectedUid } = get();
        const indices = get().selectedIndices();
        const now = Date.now();
        const continuing = editBatch !== null
          && editBatch.track === track
          && isContinuingEdit("rotate", String(delta), now);
        const nextTrack = indices.length > 1
          ? rotatePieces(track, selectedUidsFromIndices(track, indices), delta)
          : selectedUid
            ? rotatePiece(track, selectedUid, delta)
            : track;
        if (nextTrack === track) return;
        if (!continuing) {
          endEditBatch();
          set({ track: nextTrack });
          editBatch = { startedAt: now, kind: "rotate", delta: String(delta), track: get().track };
          return;
        }
        const history = useEditorStore.temporal.getState();
        history.pause();
        set({ track: nextTrack });
        history.resume();
        extendEditBatch("rotate", String(delta), get().track, now);
      },

      setSelectedTurn: (turn) => {
        if (!Number.isFinite(turn)) return;
        finishDragOfSelected(get);
        const { track } = get();
        const indices = get().selectedIndices();
        const patches: Array<[string, PiecePatch]> = [];
        for (let indexPosition = 0; indexPosition < indices.length; indexPosition++) {
          const index = indices[indexPosition]!;
          const piece = track.pieces[index];
          if (!piece) continue;
          const nextTurn = normalizeAngle(turn);
          if (piece.turn !== nextTurn) patches.push([piece.uid, { turn: nextTurn }]);
        }
        const next = updatePieces(track, patches);
        if (next !== track) set({ track: next });
      },

      rotateTrack: (delta) => {
        if (!delta) return;
        set({ track: rotateTrack(get().track, delta) });
        // 旋转后包围盒方向变化，自动重新取景，避免赛道跑到画布外
        get().fitToView();
      },

      rebuildLayout: () => {
        const track = get().track;
        // 极大有限值乘 1000 会溢出成 Infinity；这类值已无法继续细分，
        // 直接保留原值，避免“规整”反而把合法位姿改成非有限值。
        const normalize = (value: number) => {
          if (!Number.isFinite(value)) return 0;
          if (Math.abs(value) > Number.MAX_VALUE / 1000) return value;
          return Math.round(value * 1000) / 1000;
        };
        let changed = false;
        const pieces = track.pieces.map((piece) => {
          if (!piece.free) return piece;
          const free = { x: normalize(piece.free.x), y: normalize(piece.free.y), heading: normalize(piece.free.heading) };
          if (free.x === piece.free.x && free.y === piece.free.y && free.heading === piece.free.heading) return piece;
          changed = true;
          return { ...piece, free };
        });
        // 数值没变时保留原引用：换引用会让 dirty 判定误报「未保存」，并写一份多余草稿。
        // 数值变了才换对象让布局缓存失效；这一步只是清理浮点误差，不占用一次撤销。
        if (!changed) return;
        const history = useEditorStore.temporal.getState();
        history.pause();
        set({ track: { ...track, pieces } });
        history.resume();
      },

      autoAlign: () => {
        finishDragOfSelected(get);
        get().rebuildLayout();
        const { track, count } = autoAlignTrack(get().track);
        if (count > 0) set({ track });
        return count;
      },

      toggleFlipSelected: () => {
        finishDragOfSelected(get);
        const indices = get().selectedIndices();
        if (indices.length > 1) {
          const { track } = get();
          const layout = buildLayout(track);
          const patches: Array<[string, PiecePatch]> = indices.map((index) => [
            track.pieces[index]!.uid,
            { flip: !(layout.pieces[index]?.flip ?? track.pieces[index]!.flip), autoTurn: false },
          ]);
          const next = updatePieces(track, patches);
          set({ track: next });
          return;
        }
        const { track, selectedUid } = get();
        if (selectedUid) set({ track: toggleFlip(track, selectedUid) });
      },

      toggleReverseSelected: () => {
        finishDragOfSelected(get);
        const { track: current } = get();
        const reversible = (uid: string) => {
          const piece = current.pieces.find((p) => p.uid === uid);
          const kind = piece ? getPieceDef(piece.defId)?.height.kind : undefined;
          return kind !== undefined && kind !== "flat";
        };
        const indices = get().selectedIndices();
        if (indices.length > 1) {
          const patches: Array<[string, PiecePatch]> = [];
          for (let indexPosition = 0; indexPosition < indices.length; indexPosition++) {
            const index = indices[indexPosition]!;
            const piece = current.pieces[index]!;
            if (reversible(piece.uid)) patches.push([piece.uid, { reverse: !piece.reverse }]);
          }
          const next = updatePieces(current, patches);
          set({ track: next });
          return;
        }
        const { selectedUid } = get();
        if (!selectedUid || !reversible(selectedUid)) return;
        set({ track: updatePiece(current, selectedUid, { reverse: !current.pieces.find((p) => p.uid === selectedUid)!.reverse }) });
      },

      clear: () => set({ track: clearTrack(get().track), selectedUid: null, selection: null, drag: null, clipboardPastes: 0 }),

      setTurnMode: (mode) => {
        if (mode !== "auto" && mode !== "right" && mode !== "left") return;
        finishDragOfSelected(get);
        const indices = get().selectedIndices();
        if (indices.length === 0) return;
        const { track } = get();
        const flip = mode === "right";
        // 多选：只设置选区内弯道的转向模式；直道等没有转向概念，写入 flip 只会产生无意义数据。
        const patches: Array<[string, PiecePatch]> = [];
        for (let indexPosition = 0; indexPosition < indices.length; indexPosition++) {
          const i = indices[indexPosition]!;
          const piece = track.pieces[i]!;
          const def = getPieceDef(piece.defId);
          if (!def || !isTurningPath(def.path)) continue;
          patches.push([piece.uid, { autoTurn: mode === "auto", flip }]);
        }
        set({ track: updatePieces(track, patches) });
      },

      undo: () => {
        useEditorStore.temporal.getState().undo();
        const snapshot = deletedSelection;
        if (snapshot && get().track === snapshot.track) {
          const indices = new Map<string, number>();
          get().track.pieces.forEach((piece, index) => indices.set(piece.uid, index));
          const selected = snapshot.uids.map((uid) => indices.get(uid)).filter((index): index is number => index !== undefined);
          if (selected.length > 0) {
            const selection = selectionFromIndices(selected, get().track.pieces.length);
            const primary = get().track.pieces[selection.head]!.uid;
            set({ selection, selectedUid: primary });
          }
        } else {
          dropMissingSelection();
        }
      },

      redo: () => {
        useEditorStore.temporal.getState().redo();
        if (deletedSelection && get().track !== deletedSelection.track) set({ selectedUid: null, selection: null, drag: null });
        dropMissingSelection();
      },
    }),
    {
      limit: HISTORY_LIMIT,
      partialize: (state) => ({ track: state.track }),
      equality: (past, current) => past.track === current.track,
    },
  ),
);

/** 从任意下标集合重建 Selection：取最长的连续段作为 anchor/head，其余放进 extra */
export function selectionFromIndices(indices: readonly number[], pieceCount?: number): Selection {
  // 恢复的历史/外部数据可能带着 NaN、小数或负下标；直接排序会把这些值当作
  // anchor/head，后续选区遍历与高亮都会失效。先按合法整数下标净化。
  // 提供 pieceCount 时还要钳制上界，与 store 的 selectedIndices 用同一口径，
  // 否则越界下标会成为幽灵锚点让后续 addPiece/删除锚点操作静默失败。
  const last = typeof pieceCount === "number" && Number.isFinite(pieceCount) ? Math.ceil(pieceCount) - 1 : Infinity;
  const valid = Array.isArray(indices)
    ? indices.filter((index) => Number.isInteger(index) && index >= 0 && index <= last)
    : [];
  const sorted = [...new Set(valid)].sort((a, b) => a - b);
  if (sorted.length === 0) return { anchor: 0, head: 0 };
  const first = sorted[0]!;
  if (sorted.length === 1) return { anchor: first, head: first };
  let bestStart = first;
  let bestEnd = first;
  let runStart = first;
  let runEnd = first;
  for (let position = 1; position < sorted.length; position++) {
    const index = sorted[position]!;
    if (index === runEnd + 1) {
      runEnd = index;
    } else {
      runStart = index;
      runEnd = index;
    }
    if (runEnd - runStart > bestEnd - bestStart) {
      bestStart = runStart;
      bestEnd = runEnd;
    }
  }
  const extra = sorted.filter((index) => index < bestStart || index > bestEnd);
  return { anchor: bestStart, head: bestEnd, extra };
}

/** 给定 uid 返回应一起操作的连续下标：有选区且包含该 uid 时用选区，否则只用该模块 */
function selectedIndicesOf(track: Track, selection: Selection | null, uid: string): number[] {
  const index = trackPieceIndex(track).get(uid) ?? -1;
  if (index < 0) return [];
  if (!selection) return [index];
  // 持久化状态里的选区端点可能是 NaN/Infinity/小数；直接放到整数循环里会下溢到
  // -Infinity 后无限递增，或跳过所有下标。与 selectedIndices 的钳制口径保持一致。
  const last = track.pieces.length - 1;
  const clamp = (value: number): number => Number.isFinite(value)
    ? Math.max(0, Math.min(last, Math.round(value)))
    : value === Number.POSITIVE_INFINITY ? last : 0;
  const from = clamp(selection.anchor);
  const to = clamp(selection.head);
  const inRange = index >= from && index <= to;
  const rawExtra = Array.isArray(selection.extra) ? selection.extra : [];
  const inExtra = rawExtra.includes(index);
  if (!inRange && !inExtra) return [index];
  const seen = new Set<number>();
  const indices: number[] = [];
  for (let i = from; i <= to; i++) {
    if (i < 0 || i > last) continue;
    indices.push(i);
    seen.add(i);
  }
  const extraIndices = rawExtra;
  for (let extraIndexPosition = 0; extraIndexPosition < extraIndices.length; extraIndexPosition++) {
    const extraIndex = extraIndices[extraIndexPosition]!;
    if (extraIndex < 0 || extraIndex > last || seen.has(extraIndex)) continue;
    indices.push(extraIndex);
    seen.add(extraIndex);
  }
  return indices;
}

/** 载入/新建赛道时清空撤销历史，避免 Ctrl+Z 跳回上一条完全不同的赛道 */
function clearHistory(): void {
  endEditBatch();
  useEditorStore.temporal.getState().clear();
}

/**
 * 编辑选中模块前，若该模块正在被拖拽，先把拖拽位置落盘并清掉 drag。
 * 否则 drag 里按下时固定的 flip/pose 会在松手时覆盖这次编辑（镜像/旋转/反接被吞）。
 */
function finishDragOfSelected(get: () => EditorState): void {
  const { drag } = get();
  if (!drag) return;
  useEditorStore.setState({ drag: null, track: committedDragTrack(get().track, drag) });
}

/** 撤销或重做后，选中/拖拽的模块可能已经不存在，这时取消选中并结束拖拽 */
function dropMissingSelection() {
  const state = useEditorStore.getState();
  const { selectedUid, track, drag, selection } = state;
  const exists = (uid: string) => track.pieces.some((piece) => piece.uid === uid);

  if (selection) {
    // 单选：新增的模块被撤销后已不存在，不能把选区收缩到同一下标的另一个模块。
    // 多选：选区下标越界时收缩到有效范围，而不是整段丢失。
    // 撤销可能改变数组长度，此时无法精确对应原来的模块，只保证下标合法、选区部分保留。
    const last = track.pieces.length - 1;
    if (last < 0 || (selectedUid && !exists(selectedUid) && selection.anchor === selection.head)) {
      useEditorStore.setState({ selection: null, selectedUid: null });
    } else {
      const clamp = (value: number): number => Number.isFinite(value)
        ? Math.max(0, Math.min(last, Math.round(value)))
        : 0;
      const anchor = clamp(selection.anchor);
      const head = clamp(selection.head);
      const rawExtra = Array.isArray(selection.extra) ? selection.extra : [];
      useEditorStore.setState({
        selection: { anchor, head, extra: rawExtra.filter((index) => index >= 0 && index <= last) },
        // 选区本身未变且主选中模块仍存在时保留它：撤销只改赛道内容，
        // 不应把多选的「最后点击项」静默改成区间 head。
        selectedUid: selectedUid && exists(selectedUid) ? selectedUid : track.pieces[head]?.uid ?? null,
      });
    }
  } else if (selectedUid && !exists(selectedUid)) {
    state.select(null);
  }

  // 撤销会改变赛道内容，拖拽里缓存的布局一定过期；此时结束拖拽，避免继续移动已变化的模块
  if (drag) useEditorStore.setState({ drag: null });
}

/** 是否可以撤销 */
export function useCanUndo(): boolean {
  return useStore(useEditorStore.temporal, (state) => state.pastStates.length > 0);
}

/** 是否可以重做 */
export function useCanRedo(): boolean {
  return useStore(useEditorStore.temporal, (state) => state.futureStates.length > 0);
}
