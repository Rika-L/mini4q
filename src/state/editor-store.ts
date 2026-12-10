import { autoAlignTrack, buildLayout, isPortConnected, snapFreePose, type SnapTarget, type TrackLayout } from "@/core/geom";
import { advance, samplePiece } from "@/core/geom/sample";
import { clearTrack, insertPiece, removePiece, removePieces, rotatePiece, rotatePieces, rotateTrack, toggleFlip, updatePiece } from "@/core/edit";
import { createTrack } from "@/core/model/factory";
import { defaultTrack } from "@/core/presets";
import { getPieceDef } from "@/core/catalog";
import { isTurningPath, type FreePose, type Piece, type Track } from "@/core/model/types";
import { fitCamera, zoomCamera, type Camera } from "@/render2d/camera";
import { DEFAULT_COLOR_MODE } from "@/render2d/height-color";
import { normalizeAngle, rotate } from "@/core/geom/math";
import { sanitizeTrackName } from "@/lib/file-name";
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
  /**
   * 紧随其后、原本接在被拖模块上的模块。拖动只移动选中的模块，
   * 所以按下时先把这个模块固定在原位，避免它被新的出口带着走。
   */
  following?: { uid: string; pose: FreePose };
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
function freePoseOf(piece: { entry: { x: number; y: number; heading: number }; piece: { turn: number } }): FreePose {
  return {
    x: piece.entry.x,
    y: piece.entry.y,
    heading: normalizeAngle(piece.entry.heading - piece.piece.turn),
  };
}

/** 拖动过程中显示的赛道：把被拖动模块换成当前摆放位置，并固定紧随其后的模块 */
export function trackWithDrag(track: Track, drag: DragState | null): Track {
  if (!drag) return track;
  const index = track.pieces.findIndex((piece) => piece.uid === drag.uid);
  if (index < 0) return track;
  const pieces = [...track.pieces];
  // 多选整组：预览时把所有选中模块都换成当前位姿
  if (drag.groupPoses) {
    drag.groupPoses.forEach((pose, uid) => {
      const at = pieces.findIndex((piece) => piece.uid === uid);
      const current = pieces[at];
      if (current) {
        // 预览也固定各模块自己的解析镜像，避免 autoTurn 在拖动中重新翻面
        const flip = drag.groupFlips?.get(uid);
        pieces[at] = { ...current, free: pose, autoTurn: false, ...(flip === undefined ? {} : { flip }) };
      }
    });
    if (drag.following) {
      const at = pieces.findIndex((piece) => piece.uid === drag.following!.uid);
      if (at >= 0) pieces[at] = { ...pieces[at]!, free: drag.following.pose };
    }
    return { ...track, pieces };
  }
  // 显示时同样固定镜像，保证预览、吸附计算与松手后的形状是同一块模块
  pieces[index] = { ...pieces[index], free: drag.pose, autoTurn: false, flip: drag.flip };
  if (drag.following) {
    const at = pieces.findIndex((piece) => piece.uid === drag.following!.uid);
    if (at >= 0) pieces[at] = { ...pieces[at], free: drag.following.pose };
  }
  return { ...track, pieces };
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

/** 连续选区：数组下标的锚点与当前端；anchor===head 即单选 */
export interface Selection {
  anchor: number;
  head: number;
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
  /** 框选：选中世界坐标矩形内的所有模块（取连续区间，与当前选区模型一致） */
  selectBox: (rect: { x: number; y: number; w: number; h: number }) => void;
  /** 当前连续选区覆盖的模块下标（升序） */
  selectedIndices: () => number[];
  /** 整体旋转选区内的模块 */
  rotateSelection: (delta: number) => void;
  setCamera: (camera: Camera) => void;
  setViewport: (width: number, height: number) => void;
  toggleGrid: () => void;
  toggleLabels: () => void;
  /** 让整条赛道适应窗口 */
  fitToView: () => void;
  /** 以画布中心为基准缩放，factor 大于 1 为放大 */
  zoomBy: (factor: number) => void;

  /** 添加模块：插在选中模块后面，没有选中项时追加到末尾；新模块成为选中项 */
  addPiece: (defId: string, partial?: Partial<Piece>) => void;
  /** 删除选中模块（含起点） */
  removeSelected: () => void;
  /** 选中模块入口处的附加转角，delta 为正数逆旋、负数顺旋 */
  rotateSelected: (delta: number) => void;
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
      showLabels: true,
      savedSnapshot: null,
      persisted: false,
      drag: null,
      hoverUid: null,
      colorMode: DEFAULT_COLOR_MODE,
      viewMode: "2d",
      canvasFreeView: false,
      multiSelectMode: false,
      rendererId: DEFAULT_RENDERER_ID,

      setHover: (uid) => {
        if (get().hoverUid !== uid) set({ hoverUid: uid });
      },
      setColorMode: (colorMode) => set({ colorMode }),
      setRendererId: (rendererId) => {
        if (typeof window !== "undefined") writeRendererId(rendererId);
        set({ rendererId });
      },
      hydrateRendererId: () => {
        const saved = readRendererId();
        if (get().rendererId !== saved) set({ rendererId: saved });
      },
      setViewMode: (viewMode) => set({ viewMode }),
      toggleCanvasFreeView: () => set((state) => ({ canvasFreeView: !state.canvasFreeView })),
      toggleMultiSelectMode: () => set((state) => ({ multiSelectMode: !state.multiSelectMode })),

      beginDrag: (uid, world) => {
        const { track, selection } = get();
        const layout = buildLayout(track);
        const index = layout.pieces.findIndex((p) => p.piece.uid === uid);
        const piece = layout.pieces[index];
        if (!piece?.def) return;
        const start = freePoseOf(piece);

        // 多选：被拖模块在选区内且选区 > 1 时，整组一起移动
        const selectedIdx = selectedIndicesOf(track, selection, uid);
        if (selectedIdx.length > 1) {
          const groupOrigins = new Map<string, FreePose>();
          const groupFlips = new Map<string, boolean>();
          for (const i of selectedIdx) {
            const p = layout.pieces[i]!;
            groupOrigins.set(p.piece.uid, freePoseOf(p));
            // 每个弯道都要固定自己按下时解析出的镜像，不能统一用主拖模块的 flip
            groupFlips.set(p.piece.uid, p.flip);
          }
          // 选区后紧邻的模块若未自由摆放，整组移动会带动它；先固定它的位置
          const afterIndex = Math.max(...selectedIdx) + 1;
          const afterPiece = layout.pieces[afterIndex];
          const following = afterPiece?.def && !afterPiece.piece.free
            ? { uid: afterPiece.piece.uid, pose: freePoseOf(afterPiece) }
            : undefined;
          set({ drag: { uid, start, flip: piece.flip, origin: world, pose: start, target: null, targets: [], hints: [], groupOrigins, groupFlips, following, layout } });
          return;
        }

        // 后续模块原本接在被拖模块上，先记下它的位置，拖动时一并固定，只移动选中的模块
        const next = layout.pieces[index + 1];
        const following = next?.def && !next.piece.free ? { uid: next.piece.uid, pose: freePoseOf(next) } : undefined;
        const selectedIndex = track.pieces.findIndex((piece) => piece.uid === uid);
        set({
          drag: { uid, start, flip: piece.flip, origin: world, pose: start, target: null, targets: [], hints: [], following, layout },
          selectedUid: uid,
          selection: selectedIndex >= 0 ? { anchor: selectedIndex, head: selectedIndex } : null,
        });
      },

      moveDrag: (world) => {
        const drag = get().drag;
        if (!drag) return;
        // 多选整组拖动：按指针位移平移所有选中模块，落盘 pose 供 endDrag 使用
        if (drag.groupOrigins) {
          const dx = world.x - drag.origin.x;
          const dy = world.y - drag.origin.y;
          const origins = drag.groupOrigins;
          const moved = new Map<string, FreePose>();
          origins.forEach((pose, uid) => moved.set(uid, { ...pose, x: pose.x + dx, y: pose.y + dy }));
          set({ drag: { ...drag, pose: moved.get(drag.uid) ?? drag.pose, groupPoses: moved } });
          return;
        }
        // 复用按下时的布局：拖拽期间其它模块不动，吸附只需要这份静态数据
        const layout = drag.layout;
        const piece = layout.pieces.find((p) => p.piece.uid === drag.uid);
        if (!piece?.def) return;
        // 先按指针移动的位移摆出一个未吸附的位置，再让吸附决定最终位置
        const entry = {
          ...piece.entry,
          x: drag.start.x + (world.x - drag.origin.x),
          y: drag.start.y + (world.y - drag.origin.y),
        };
        // 用按下时的镜像采样：吸附时算出的出口才与画布上显示的出口一致
        const { exit } = samplePiece(piece.def, entry, drag.flip, layout.trackWidth, piece.piece.reverse);
        const snap = snapFreePose(layout, {
          index: piece.index,
          turn: piece.piece.turn,
          entry,
          exit,
        });
        set({ drag: { ...drag, pose: snap.pose, target: snap.target ?? null, targets: snap.targets, hints: snap.hints } });
      },

      endDrag: () => {
        const drag = get().drag;
        if (!drag) return;
        // 多选整组：把所有选中模块的当前位姿一次性写回
        if (drag.groupPoses) {
          let track = get().track;
          drag.groupPoses.forEach((pose, uid) => {
            const flip = drag.groupFlips?.get(uid);
            track = updatePiece(track, uid, { free: pose, autoTurn: false, ...(flip === undefined ? {} : { flip }) });
          });
          if (drag.following) track = updatePiece(track, drag.following.uid, { free: drag.following.pose });
          set({ drag: null, track });
          return;
        }
        // 手工拖动视为用户接管了弯道方向，固定镜像，避免之后自动转向又把它翻过去
        let track = updatePiece(get().track, drag.uid, { free: drag.pose, autoTurn: false, flip: drag.flip });
        if (drag.following) track = updatePiece(track, drag.following.uid, { free: drag.following.pose });
        set({ drag: null, track });
      },

      setTrack: (track) => {
        // 外部载入的赛道（导入、草稿恢复）都是未保存内容，必须清掉旧快照，
        // 否则会沿用上一条赛道的「已保存」状态。
        set({ track, selectedUid: null, selection: null, drag: null, hoverUid: null, savedSnapshot: null, persisted: false });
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
        set({ track, selectedUid: null, selection: null, drag: null, hoverUid: null, savedSnapshot: track, persisted: true });
        clearHistory();
      },

      newTrack: () => {
        const track = createTrack();
        // 新赛道内容是干净的，但还没有保存过
        set({ track, selectedUid: null, selection: null, drag: null, hoverUid: null, savedSnapshot: track, persisted: false });
        clearHistory();
      },

      markSaved: (savedTrack) => {
        const current = get().track;
        // 保存是异步的；期间用户可能继续编辑，此时不能把新内容标记为已保存
        if (savedTrack && current !== savedTrack) return;
        set({ savedSnapshot: current, persisted: true });
      },
      markUnsaved: () => set({ persisted: false }),
      markUnsavedButPersisted: () => set({ persisted: true }),
      select: (uid) => {
        if (!uid) {
          set({ selectedUid: null, selection: null });
          return;
        }
        const index = get().track.pieces.findIndex((piece) => piece.uid === uid);
        set({ selectedUid: uid, selection: index >= 0 ? { anchor: index, head: index } : null });
      },

      selectRange: (uid) => {
        const { track, selection } = get();
        const index = track.pieces.findIndex((piece) => piece.uid === uid);
        if (index < 0) return;
        // 已有选区时以原锚点扩展；否则以当前选中项为锚点
        const anchor = selection?.anchor ?? track.pieces.findIndex((piece) => piece.uid === get().selectedUid);
        const start = anchor >= 0 ? anchor : index;
        set({ selection: { anchor: start, head: index }, selectedUid: uid });
      },

      selectBox: (rect) => {
        const { track } = get();
        const layout = buildLayout(track);
        // 与矩形相交的模块：包围盒有重叠即命中
        const hits = layout.pieces.filter(
          (p) =>
            p.def &&
            p.bounds.maxX >= rect.x &&
            p.bounds.minX <= rect.x + rect.w &&
            p.bounds.maxY >= rect.y &&
            p.bounds.minY <= rect.y + rect.h,
        );
        if (hits.length === 0) {
          set({ selection: null, selectedUid: null });
          return;
        }
        const indices = hits.map((p) => p.index).sort((a, b) => a - b);
        const head = indices[indices.length - 1]!;
        set({ selection: { anchor: indices[0]!, head }, selectedUid: track.pieces[head]!.uid });
      },

      selectedIndices: () => {
        const { selection, track } = get();
        if (!selection) {
          const index = track.pieces.findIndex((piece) => piece.uid === get().selectedUid);
          return index >= 0 ? [index] : [];
        }
        const from = Math.min(selection.anchor, selection.head);
        const to = Math.max(selection.anchor, selection.head);
        return Array.from({ length: to - from + 1 }, (_, offset) => from + offset).filter(
          (index) => index >= 0 && index < track.pieces.length,
        );
      },

      rotateSelection: (delta) => {
        const indices = get().selectedIndices();
        if (indices.length === 0) return;
        const uids = new Set(indices.map((index) => get().track.pieces[index]!.uid));
        set({ track: rotatePieces(get().track, uids, delta) });
      },

      setCamera: (camera) => set({ camera }),
      toggleGrid: () => set((state) => ({ showGrid: !state.showGrid })),
      toggleLabels: () => set((state) => ({ showLabels: !state.showLabels })),
      setViewport: (width, height) => {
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
        const { camera, viewport } = get();
        if (viewport.width === 0 || viewport.height === 0) return;
        const center = { x: viewport.width / 2, y: viewport.height / 2 };
        set({ camera: zoomCamera(camera, factor, center, viewport) });
      },

      addPiece: (defId, partial = {}) => {
        const { track, selectedUid } = get();
        // 新加入的弯道默认自动转向，用户可以在工具栏里改成固定向左或向右
        const def = getPieceDef(defId);
        const auto = def && isTurningPath(def.path) ? { autoTurn: true } : {};
        // 往选中模块「没有连接的那一边」加：前端空、后端连 → 插前端；前端连、后端空 → 插后端。
        // 「前端/后端」按赛道行进方向，不看数组顺序。两端状态不明时默认后端。
        let where: "before" | "after" = "after";
        let freePose: FreePose | undefined;
        if (selectedUid) {
          const layout = buildLayout(track);
          const index = track.pieces.findIndex((piece) => piece.uid === selectedUid);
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
        const result = insertPiece(track, defId, selectedUid, piecePartial, {}, where);
        if (!result) return;
        // 插到前端会让旧选区下标整体偏移；按新 uid 重新定位，避免 selectedUid 与 selection 指向不同模块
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
        const nextTrack = indices.length > 1
          ? removePieces(track, new Set(indices.map((i) => track.pieces[i]!.uid)))
          : removePiece(track, selectedUid);
        // 被删的模块可能正在拖拽，删除后 drag 必须一起清掉
        set({ track: nextTrack, selectedUid: null, selection: null, drag: null });
      },

      rotateSelected: (delta) => {
        finishDragOfSelected(get);
        const indices = get().selectedIndices();
        if (indices.length > 1) {
          get().rotateSelection(delta);
          return;
        }
        const { track, selectedUid } = get();
        if (selectedUid) set({ track: rotatePiece(track, selectedUid, delta) });
      },

      rotateTrack: (delta) => {
        if (!delta) return;
        set({ track: rotateTrack(get().track, delta) });
        // 旋转后包围盒方向变化，自动重新取景，避免赛道跑到画布外
        get().fitToView();
      },

      rebuildLayout: () => {
        const track = get().track;
        const round = (value: number) => Math.round(value * 1000) / 1000;
        let changed = false;
        const pieces = track.pieces.map((piece) => {
          if (!piece.free) return piece;
          const free = { x: round(piece.free.x), y: round(piece.free.y), heading: round(piece.free.heading) };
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
          let next = track;
          for (const i of indices) {
            const piece = next.pieces[i]!;
            next = updatePiece(next, piece.uid, { flip: !piece.flip, autoTurn: false });
          }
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
          return kind === "profile" || kind === "slope";
        };
        const indices = get().selectedIndices();
        if (indices.length > 1) {
          let next = current;
          for (const i of indices) {
            const piece = next.pieces[i]!;
            if (reversible(piece.uid)) next = updatePiece(next, piece.uid, { reverse: !piece.reverse });
          }
          set({ track: next });
          return;
        }
        const { selectedUid } = get();
        if (!selectedUid || !reversible(selectedUid)) return;
        set({ track: updatePiece(current, selectedUid, { reverse: !current.pieces.find((p) => p.uid === selectedUid)!.reverse }) });
      },

      clear: () => set({ track: clearTrack(get().track), selectedUid: null, selection: null, drag: null }),

      setTurnMode: (mode) => {
        finishDragOfSelected(get);
        const indices = get().selectedIndices();
        if (indices.length === 0) return;
        const { track } = get();
        const flip = mode === "right";
        // 多选：统一设置整个选区的转向模式
        let next = track;
        for (const i of indices) next = updatePiece(next, track.pieces[i]!.uid, { autoTurn: mode === "auto", flip });
        set({ track: next });
      },

      undo: () => {
        useEditorStore.temporal.getState().undo();
        dropMissingSelection();
      },

      redo: () => {
        useEditorStore.temporal.getState().redo();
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

/** 给定 uid 返回应一起操作的连续下标：有选区且包含该 uid 时用选区，否则只用该模块 */
function selectedIndicesOf(track: Track, selection: Selection | null, uid: string): number[] {
  const index = track.pieces.findIndex((piece) => piece.uid === uid);
  if (index < 0) return [];
  if (!selection || (selection.anchor !== index && selection.head !== index && (index < Math.min(selection.anchor, selection.head) || index > Math.max(selection.anchor, selection.head)))) {
    return [index];
  }
  const from = Math.min(selection.anchor, selection.head);
  const to = Math.max(selection.anchor, selection.head);
  return Array.from({ length: to - from + 1 }, (_, offset) => from + offset).filter((i) => i >= 0 && i < track.pieces.length);
}

/** 载入/新建赛道时清空撤销历史，避免 Ctrl+Z 跳回上一条完全不同的赛道 */
function clearHistory(): void {
  useEditorStore.temporal.getState().clear();
}

/**
 * 编辑选中模块前，若该模块正在被拖拽，先把拖拽位置落盘并清掉 drag。
 * 否则 drag 里按下时固定的 flip/pose 会在松手时覆盖这次编辑（镜像/旋转/反接被吞）。
 */
function finishDragOfSelected(get: () => EditorState): void {
  const { drag } = get();
  if (!drag) return;
  let track = get().track;
  // 多选整组拖动：先把组内所有模块的当前位姿落盘，再清 drag。
  // 否则组内其余模块会回退到拖动前的位置（只有主拖模块被 update）。
  if (drag.groupPoses) {
    drag.groupPoses.forEach((pose, uid) => {
      const flip = drag.groupFlips?.get(uid);
      track = updatePiece(track, uid, { free: pose, autoTurn: false, ...(flip === undefined ? {} : { flip }) });
    });
  } else {
    track = updatePiece(track, drag.uid, { free: drag.pose, autoTurn: false, flip: drag.flip });
  }
  if (drag.following) track = updatePiece(track, drag.following.uid, { free: drag.following.pose });
  useEditorStore.setState({ drag: null, track });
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
      const anchor = Math.min(selection.anchor, last);
      const head = Math.min(selection.head, last);
      useEditorStore.setState({
        selection: { anchor, head },
        selectedUid: track.pieces[head]?.uid ?? null,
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
