"use client";

import { create } from "zustand";
import { DEFAULT_PHYSICS_PARAMS, PHYSICS_PARAM_LIMITS, type PhysicsParams, type SimCameraMode, type VehicleEvent, type VehicleEventType, type VehicleTelemetry } from "@/sim3d/freebody-types";

/** 速度曲线上的事件标记：index 为其在当前 speedHistory 窗口内的位置。 */
export interface SpeedMarker {
  index: number;
  type: VehicleEventType;
}

export interface FreeBodySimState {
  playing: boolean;
  braking: boolean;
  time: number;
  rate: number;
  cameraMode: SimCameraMode;
  lane: number;
  params: PhysicsParams;
  telemetry: VehicleTelemetry | null;
  events: VehicleEvent[];
  speedHistory: number[];
  speedMarkers: SpeedMarker[];
  resetKey: number;
  toggle: () => void;
  setPlaying: (playing: boolean) => void;
  setBraking: (braking: boolean) => void;
  reset: () => void;
  setRate: (rate: number) => void;
  setCameraMode: (mode: SimCameraMode) => void;
  setLane: (lane: number) => void;
  setParams: (patch: Partial<PhysicsParams>) => void;
  resetParams: () => void;
  advance: (seconds: number) => void;
  addEvents: (events: VehicleEvent[]) => void;
  pushSpeedSample: (kmh: number, events?: VehicleEvent[]) => void;
}

export const FREE_BODY_SIM_RATES = [0.5, 1, 2] as const;
/** 速度曲线采样上限：约 12 秒 @100ms，足够观察一次换道或出弯过程。 */
export const SPEED_HISTORY_LIMIT = 120;
/** 事件列表上限：控制面板只展示最近几条，保留 100 条足够回溯一次出弯过程。 */
const EVENT_LIMIT = 100;

export const useFreeBodySimStore = create<FreeBodySimState>()((set) => ({
  playing: false,
  braking: false,
  time: 0,
  rate: 1,
  cameraMode: "orbit",
  lane: 2,
  params: { ...DEFAULT_PHYSICS_PARAMS },
  telemetry: null,
  events: [],
  speedHistory: [],
  speedMarkers: [],
  resetKey: 0,
  toggle: () => set((state) => ({ playing: !state.playing })),
  setPlaying: (playing) => set((state) => state.playing === playing ? state : { playing }),
  setBraking: (braking) => set((state) => state.braking === braking ? state : { braking }),
  reset: () => set((state) => ({ playing: false, braking: false, time: 0, telemetry: null, events: [], speedHistory: [], speedMarkers: [], resetKey: state.resetKey + 1 })),
  setRate: (rate) => set((state) => state.rate === rate ? state : { rate }),
  setCameraMode: (cameraMode) => set((state) => state.cameraMode === cameraMode ? state : { cameraMode }),
  setLane: (lane) => set((state) => {
    const next = Math.max(0, Math.min(4, Math.round(lane)));
    return state.lane === next ? state : { lane: next };
  }),
  setParams: (patch) => set((state) => {
    let params: PhysicsParams | null = null;
    for (const key in patch) {
      if (!Object.prototype.hasOwnProperty.call(patch, key)) continue;
      const paramKey = key as keyof PhysicsParams;
      const value = patch[paramKey];
      if (typeof value !== "number" || !Number.isFinite(value)) continue;
      const limits = PHYSICS_PARAM_LIMITS[paramKey];
      const clamped = Math.max(limits[0], Math.min(limits[1], value));
      if (clamped === state.params[paramKey]) continue;
      if (!params) params = { ...state.params };
      params[paramKey] = clamped;
    }
    return params ? { params } : state;
  }),
  resetParams: () => set({ params: { ...DEFAULT_PHYSICS_PARAMS } }),
  // Callers pass simulated seconds, already scaled by the selected rate.
  advance: (seconds) => set((state) => ({ time: state.time + seconds })),
  addEvents: (events) => set((state) => {
    if (!events.length) return state;
    const kept = Math.max(0, EVENT_LIMIT - events.length);
    const next = kept > 0 ? state.events.slice(-kept) : [];
    for (let index = Math.max(0, events.length - EVENT_LIMIT); index < events.length; index++) next.push(events[index]!);
    return { events: next };
  }),
  pushSpeedSample: (kmh, newEvents) => set((state) => {
    const hasEvents = !!newEvents?.length;
    if (!Number.isFinite(kmh) && !hasEvents) return state;
    const rolling = state.speedHistory.length >= SPEED_HISTORY_LIMIT;
    const history = rolling
      ? state.speedHistory.slice(1)
      : state.speedHistory.slice();
    if (Number.isFinite(kmh)) history.push(kmh);
    let events = state.events;
    let markers = rolling
      ? state.speedMarkers.map((marker) => ({ index: marker.index - 1, type: marker.type })).filter((marker) => marker.index >= 0)
      : state.speedMarkers.slice();
    if (hasEvents) {
      const incoming = newEvents!;
      const kept = Math.max(0, EVENT_LIMIT - incoming.length);
      events = kept > 0 ? state.events.slice(-kept) : [];
      for (let index = Math.max(0, incoming.length - EVENT_LIMIT); index < incoming.length; index++) events.push(incoming[index]!);
      // 同一节流窗口的事件都归到刚写入（或最后一个）采样点，与曲线位置一一对应
      const sampleIndex = history.length - 1;
      if (sampleIndex >= 0) {
        for (let index = 0; index < incoming.length; index++) markers.push({ index: sampleIndex, type: incoming[index]!.type });
      }
    }
    if (markers.length > EVENT_LIMIT) markers = markers.slice(-EVENT_LIMIT);
    return {
      speedHistory: Number.isFinite(kmh) ? history : state.speedHistory,
      speedMarkers: markers,
      events,
    };
  }),
}));
