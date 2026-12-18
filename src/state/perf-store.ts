import { create } from "zustand";

/**
 * 全局性能采样：独立于编辑器主 store，避免高频更新触发赛道重算。
 *
 * 两类指标口径不同，不可混用：
 * - 帧率/fps 来自 rAF 相邻帧的真实时间间隔，反映页面整体流畅度；
 * - 绘制耗时来自各视图渲染器上报，反映单次绘制成本。
 *
 * rAF 采样在 usePerfSampler 中节流批量上报，本 store 只在收到批次时更新。
 */
export interface PerfSample {
  /** 真实帧率（1000 / 平均帧间隔），全局口径 */
  fps: number;
  /** 最近一帧间隔（ms） */
  frameMs: number;
  /** 最近 FRAME_WINDOW 帧的平均间隔 */
  avgFrameMs: number;
  /** 最近 FRAME_WINDOW 帧间隔的 P95，反映卡顿 */
  p95FrameMs: number;
  /** 场景构建耗时（ms），layout / colorMode / rendererId 变化时重算 */
  prepareMs: number;
  /** 最近一次绘制耗时（ms），视图渲染器上报 */
  drawMs: number;
  /** 最近 FRAME_WINDOW 次绘制耗时的均值 */
  avgDrawMs: number;
  /** 最近 FRAME_WINDOW 次绘制耗时的 P95 */
  p95DrawMs: number;
  /** 累计绘制次数，用于直观确认切换是否触发重绘 */
  drawCount: number;
  /** 场景面数 */
  faces: number;
  /** 当前视图 */
  viewMode: "2d" | "3d" | "canvas";
  /** 构建/绘制/面数指标来自哪个视图，用于避免跨视图展示过期数据 */
  metricsViewMode: "2d" | "3d" | "canvas";
  /** 当前渲染器 */
  rendererId: string;
  /** 是否已有采样数据 */
  active: boolean;
}

const FRAME_WINDOW = 60;

/** 定位 ArrayLike 里最近 length 个元素的起点，length 钳制在 [0, windowSize]。 */
export function recentWindowStart(count: number, windowSize: number): { start: number; length: number } {
  if (!Number.isFinite(count) || count <= 0 || !Number.isFinite(windowSize) || windowSize <= 0) {
    return { start: 0, length: 0 };
  }
  const length = Math.min(Math.floor(count), Math.floor(windowSize));
  if (length <= 0) return { start: 0, length: 0 };
  return { start: Math.floor(count) - length, length };
}

interface PerfState extends PerfSample {
  setPrepare: (ms: number, faces: number, rendererId: string, viewMode: PerfSample["viewMode"]) => void;
  pushDraw: (ms: number, viewMode: PerfSample["viewMode"]) => void;
  reportFrames: (intervals: ArrayLike<number>, length: number) => void;
  setViewMode: (mode: PerfSample["viewMode"]) => void;
  setRendererId: (rendererId: string) => void;
  reset: () => void;
}

const initial: PerfSample = {
  fps: 0,
  frameMs: 0,
  avgFrameMs: 0,
  p95FrameMs: 0,
  prepareMs: 0,
  drawMs: 0,
  avgDrawMs: 0,
  p95DrawMs: 0,
  drawCount: 0,
  faces: 0,
  viewMode: "2d",
  metricsViewMode: "canvas",
  rendererId: "jiangmen",
  active: false,
};

/**
 * 绘制耗时滑窗：固定长度循环缓冲，避免每帧 pushDraw 复制并排序数组。
 * 写入位置、已存数量保存在模块级；只在本模块同步调用，不跨渲染帧持有临时数组。
 */
const drawRing = new Float64Array(FRAME_WINDOW);
let drawRingStart = 0;
let drawRingCount = 0;
/** summarize 结果缓冲：两个调用方都在同一同步块内读取 avg/p95，不持有引用。 */
const summaryScratch = { avg: 0, p95: 0 };
/** 原地选出第 k 小元素；p95 只需一个顺序统计量，无需整窗排序。 */
function selectNth(values: number[], length: number, k: number): number {
  let low = 0;
  let high = length - 1;
  while (low < high) {
    const pivot = values[low + ((high - low) >> 1)]!;
    let less = low;
    let equal = low;
    let greater = high;
    while (equal <= greater) {
      const value = values[equal]!;
      if (value < pivot) {
        swap(values, less, equal);
        less++;
        equal++;
      } else if (value > pivot) {
        swap(values, equal, greater);
        greater--;
      } else {
        equal++;
      }
    }
    if (k < less) high = less - 1;
    else if (k > greater) low = greater + 1;
    else return pivot;
  }
  return values[k]!;
}

function swap(values: number[], left: number, right: number) {
  if (left === right) return;
  const temp = values[left]!;
  values[left] = values[right]!;
  values[right] = temp;
}

/** 统计滑窗的均值与 P95；每次统计使用独立窗口缓冲。 */
function summarize(times: ArrayLike<number>, length: number, start = 0) {
  const summary = summarizeWindow(times, length, start);
  summaryScratch.avg = summary.avg;
  summaryScratch.p95 = summary.p95;
  return summaryScratch;
}

/** 统计窗口的平均值与 P95；返回独立结果，不修改输入，也不复用调用方持有的对象。 */
export function summarizeWindow(times: ArrayLike<number>, length: number, start = 0): { avg: number; p95: number } {
  if (length === 0) {
    return { avg: 0, p95: 0 };
  }
  // 增量均值：直接累加在极大有限值（异常计时/时钟跳变）下会溢出成 Infinity，
  // 让均值与 fps 失真。采样值均为非负，差值不会溢出。
  let avg = 0;
  // 每次统计只分配一个定长窗口缓冲；不再依赖跨调用共享的模块级 scratch。
  const window = new Array<number>(length);
  const size = times.length;
  let cursor = start;
  for (let index = 0; index < length; index++) {
    const value = times[cursor]!;
    if (++cursor >= size) cursor = 0;
    avg += (value - avg) / (index + 1);
    window[index] = value;
  }
  const p95 = selectNth(window, length, Math.min(length - 1, Math.floor(length * 0.95)));
  return { avg, p95 };
}

export const usePerfStore = create<PerfState>((set) => ({
  ...initial,

  setPrepare: (prepareMs, faces, rendererId, metricsViewMode) =>
    set({
      prepareMs: Number.isFinite(prepareMs) && prepareMs >= 0 ? prepareMs : 0,
      faces: Number.isFinite(faces) && faces >= 0 ? Math.round(faces) : 0,
      rendererId,
      metricsViewMode,
      active: true,
    }),

  pushDraw: (drawMs, viewMode) =>
    set((state) => {
      if (!Number.isFinite(drawMs) || drawMs < 0) return state;
      if (drawRingCount < FRAME_WINDOW) {
        drawRing[drawRingStart + drawRingCount] = drawMs;
        drawRingCount++;
      } else {
        drawRing[drawRingStart] = drawMs;
        drawRingStart = (drawRingStart + 1) % FRAME_WINDOW;
      }
      const { avg, p95 } = summarize(drawRing, drawRingCount, drawRingStart);
      return {
        drawMs,
        avgDrawMs: avg,
        p95DrawMs: p95,
        drawCount: state.drawCount + 1,
        metricsViewMode: viewMode,
        active: true,
      };
    }),

  /** 批量上报 rAF 帧间隔，由采样器节流调用 */
  reportFrames: (intervals, count) =>
    set((state) => {
      // intervals 可能来自外部上报；空值或缺失 length 会在下方求 safeCount 时抛 TypeError。
      // 先校验容器可用、length 为有限非负数，异常整批忽略，等下一批干净数据。
      if (!intervals || typeof intervals !== "object" || !Number.isFinite(intervals.length) || intervals.length < 0) {
        return state;
      }
      // count 可能来自外部上报（非 rAF 采样器），超过数组长度时 recentWindowStart
      // 会算出越界起点，summarize 绕回读到错误元素；先把 count 夹到实际元素数。
      const safeCount = Math.min(count, intervals.length);
      const { start, length } = recentWindowStart(safeCount, FRAME_WINDOW);
      if (length <= 0) return state;
      // 单个非法帧间隔会污染均值/P95，进而让 fps 变成 NaN 或 0；整批忽略，等下一批干净数据。
      const end = start + length;
      for (let index = start; index < end; index++) {
        const value = intervals[index]!;
        if (!Number.isFinite(value) || value <= 0) return state;
      }
      const { avg, p95 } = summarize(intervals, length, start);
      return {
        frameMs: intervals[end - 1]!,
        avgFrameMs: avg,
        p95FrameMs: p95,
        fps: avg > 0 ? 1000 / avg : 0,
        active: true,
      };
    }),

  setViewMode: (viewMode) => set((state) => state.viewMode === viewMode ? state : { viewMode }),
  setRendererId: (rendererId) => set((state) => state.rendererId === rendererId ? state : { rendererId }),
  reset: () => {
    drawRingStart = 0;
    drawRingCount = 0;
    set({ ...initial });
  },
}));

/** 视图渲染器在绘制后调用，记录单次绘制耗时与来源视图 */
export function recordDraw(ms: number, viewMode: PerfSample["viewMode"]) {
  usePerfStore.getState().pushDraw(ms, viewMode);
}

/** 包装绘制并采样耗时，供 2D / Canvas 视图在 effect 内调用 */
export function measureDraw<T>(draw: () => T, viewMode: PerfSample["viewMode"]): T {
  const start = performance.now();
  const result = draw();
  recordDraw(performance.now() - start, viewMode);
  return result;
}

/** 场景构建后调用 */
export function recordPrepare(ms: number, faces: number, rendererId: string) {
  usePerfStore.getState().setPrepare(ms, faces, rendererId, "canvas");
}

/** 批量上报全局帧间隔 */
export function reportFrameIntervals(intervals: ArrayLike<number>, count?: number) {
  const safeCount = intervals && typeof intervals === "object" && Number.isFinite(intervals.length)
    ? intervals.length
    : 0;
  usePerfStore.getState().reportFrames(intervals, count ?? safeCount);
}

/** 同步当前视图上下文 */
export function setPerfViewMode(mode: PerfSample["viewMode"]) {
  usePerfStore.getState().setViewMode(mode);
}

/** 同步当前渲染器上下文（2D/3D 视图下无 prepare 上报，需显式同步） */
export function setPerfRendererId(id: string) {
  usePerfStore.getState().setRendererId(id);
}

export interface PrepareSample<T> {
  result: T;
  prepareMs: number;
  faces: number;
}

/**
 * 包装场景构建并只做计时，不写 store。
 *
 * 计时封装在非 React 模块内，避免在 useMemo 中直接调用 performance.now()
 * 触发 react-hooks/purity 规则；store 写入交给调用方在 useEffect 中完成，
 * 否则会在 CanvasTrackScene 渲染期间更新 PerfIndicator，触发 React 警告。
 */
export function measurePrepare<T>(build: () => T, facesOf: (result: T) => number): PrepareSample<T> {
  const start = performance.now();
  const result = build();
  return { result, prepareMs: performance.now() - start, faces: facesOf(result) };
}
