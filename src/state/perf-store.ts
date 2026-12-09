import { create } from "zustand";

/**
 * Canvas 渲染性能采样：独立于编辑器主 store，避免高频更新触发赛道重算。
 * 帧耗时采用环形缓冲计算均值与 P95，指标只保留最近 FRAME_WINDOW 帧。
 */
export interface PerfSample {
  /** 场景构建耗时（ms），layout / colorMode / rendererId 变化时重算 */
  prepareMs: number;
  /** 最近一帧绘制耗时（ms） */
  drawMs: number;
  /** 最近 FRAME_WINDOW 帧的平均绘制耗时 */
  avgDrawMs: number;
  /** 最近 FRAME_WINDOW 帧绘制耗时的 P95 */
  p95DrawMs: number;
  /** 实测帧率（fps） */
  fps: number;
  /** 场景面数 */
  faces: number;
  /** 当前渲染器 */
  rendererId: string;
  /** 是否有采样数据 */
  active: boolean;
}

const FRAME_WINDOW = 60;

interface PerfState extends PerfSample {
  frameTimes: number[];
  setPrepare: (ms: number, faces: number, rendererId: string) => void;
  pushFrame: (ms: number) => void;
  reset: () => void;
}

const initial: PerfSample = {
  prepareMs: 0,
  drawMs: 0,
  avgDrawMs: 0,
  p95DrawMs: 0,
  fps: 0,
  faces: 0,
  rendererId: "kunlun",
  active: false,
};

function summarize(times: number[]) {
  if (!times.length) return { avgDrawMs: 0, p95DrawMs: 0, fps: 0 };
  const sorted = [...times].sort((a, b) => a - b);
  const sum = times.reduce((total, value) => total + value, 0);
  return {
    avgDrawMs: sum / times.length,
    p95DrawMs: sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))]!,
    fps: sum > 0 ? (times.length * 1000) / sum : 0,
  };
}

export const usePerfStore = create<PerfState>((set) => ({
  ...initial,
  frameTimes: [],
  setPrepare: (prepareMs, faces, rendererId) => set({ prepareMs, faces, rendererId, active: true }),
  pushFrame: (ms) =>
    set((state) => {
      const frameTimes = [...state.frameTimes, ms].slice(-FRAME_WINDOW);
      return { drawMs: ms, frameTimes, ...summarize(frameTimes), active: true };
    }),
  reset: () => set({ ...initial, frameTimes: [] }),
}));

/** 供渲染组件在绘制后调用，避免直接依赖 store 的 setter 类型 */
export function recordFrame(ms: number) {
  usePerfStore.getState().pushFrame(ms);
}

/** 供渲染组件在场景构建后调用 */
export function recordPrepare(ms: number, faces: number, rendererId: string) {
  usePerfStore.getState().setPrepare(ms, faces, rendererId);
}

/**
 * 包装场景构建并采样耗时。性能计时与 store 写入封装在非 React 模块内，
 * 避免在 useMemo 中直接调用 performance.now() 触发 react-hooks/purity 规则。
 */
export function measurePrepare<T>(build: () => T, facesOf: (result: T) => number, rendererId: string): T {
  const start = performance.now();
  const result = build();
  recordPrepare(performance.now() - start, facesOf(result), rendererId);
  return result;
}
