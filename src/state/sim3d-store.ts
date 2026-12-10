"use client";

import { create } from "zustand";
import { DEFAULT_SIM3D_PARAMS, type Sim3dCameraMode, type Sim3dEvent, type Sim3dParams, type Sim3dTelemetry } from "@/sim3d/types";
import { laneTransition, setCurrentLane } from "@/sim3d/path-cache";

/** 3D 模拟状态：独立于编辑器 store，不进入撤销历史 */
export interface Sim3dState {
  /** 是否播放 */
  playing: boolean;
  /** 模拟时间（秒） */
  time: number;
  /** 播放倍速 */
  rate: number;
  /** 相机模式 */
  cameraMode: Sim3dCameraMode;
  /** 当前模拟车道 0～4 */
  lane: number;
  /** 车辆调校参数 */
  params: Sim3dParams;
  /** 最近一帧遥测，由物理循环直接写入，不订阅以避免每帧重渲染 */
  telemetry: Sim3dTelemetry | null;
  /** 事件列表 */
  events: Sim3dEvent[];
  /** 圈数 */
  laps: number;
  /** 重置计数：变化时页面重新挂载物理世界 */
  resetKey: number;
  setPlaying: (playing: boolean) => void;
  toggle: () => void;
  stop: () => void;
  reset: () => void;
  setRate: (rate: number) => void;
  setCameraMode: (mode: Sim3dCameraMode) => void;
  setLane: (lane: number) => void;
  setParams: (patch: Partial<Sim3dParams>) => void;
  resetParams: () => void;
  advance: (seconds: number) => void;
  addEvent: (event: Sim3dEvent) => void;
  incrementLap: () => void;
}

export const SIM3D_RATES = [0.5, 1, 2] as const;

export const useSim3dStore = create<Sim3dState>()((set, get) => ({
  playing: false,
  time: 0,
  rate: 1,
  cameraMode: "orbit",
  lane: 2,
  params: { ...DEFAULT_SIM3D_PARAMS },
  telemetry: null,
  events: [],
  laps: 0,
  resetKey: 0,
  setPlaying: (playing) => set({ playing }),
  toggle: () => set((state) => ({ playing: !state.playing })),
  stop: () => set({ playing: false, time: 0 }),
  reset: () => set((state) => ({
    playing: false,
    time: 0,
    telemetry: null,
    events: [],
    laps: 0,
    resetKey: state.resetKey + 1,
  })),
  setRate: (rate) => set({ rate }),
  setCameraMode: (cameraMode) => set({ cameraMode }),
  setLane: (lane) => {
    const next = Math.max(0, Math.min(4, Math.round(lane)));
    const state = get();
    if (next !== state.lane) {
      // 从当前实际车道开始过渡
      laneTransition.from = state.lane;
      laneTransition.to = next;
      laneTransition.t = 0;
      laneTransition.active = true;
    }
    set({ lane: next });
    setCurrentLane(next);
  },
  setParams: (patch) => set((state) => ({ params: { ...state.params, ...patch } })),
  resetParams: () => set({ params: { ...DEFAULT_SIM3D_PARAMS } }),
  advance: (seconds) => set((state) => ({ time: state.time + seconds * state.rate })),
  addEvent: (event) => set((state) => ({ events: [...state.events.slice(-99), event] })),
  incrementLap: () => set((state) => ({ laps: state.laps + 1 })),
}));
