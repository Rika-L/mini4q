"use client";

import { create } from "zustand";
import { DEFAULT_PHYSICS_PARAMS, LANE_COUNT, PHYSICS_PARAM_LIMITS, SIM_PLAYBACK_RATES, type PhysicsParams, type SimCameraMode, type VehicleEvent, type VehicleEventType, type VehicleTelemetry } from "@/sim3d/freebody-types";
import { clampPhysicsParam } from "@/sim3d/physics-params-io";

/** 本次重置以来需要统计的事件类型。 */
export const TRACKED_EVENT_TYPES = ["wall", "airborne", "landing", "offtrack"] as const;
export type EventCounts = Record<typeof TRACKED_EVENT_TYPES[number], number>;

/** 新建全零事件计数。 */
export function emptyEventCounts(): EventCounts {
  return { wall: 0, airborne: 0, landing: 0, offtrack: 0 };
}

/** 在已有计数上累加一批事件，返回新对象；未知类型与空批次返回原对象。 */
export function addEventCounts(current: EventCounts, events: VehicleEvent[]): EventCounts {
  let next: EventCounts | null = null;
  if (!Array.isArray(events)) return current;
  for (let index = 0; index < events.length; index++) {
    const event = events[index];
    if (!event || typeof event !== "object") continue;
    const type = event.type;
    if (!TRACKED_EVENT_TYPES.includes(type)) continue;
    if (!next) next = { ...current };
    // 计数基线可能来自恢复的状态；缺键、NaN 或负数会经 ++ 污染统计，
    // 按「尚未计数」从 0 起算，保证结果始终是非负整数。
    const base = next[type];
    next[type] = (typeof base === "number" && Number.isFinite(base) && base >= 0 ? base : 0) + 1;
  }
  return next ?? current;
}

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
  /** 本次重置以来的最高车速（km/h） */
  peakSpeed: number;
  /** 本次重置以来各事件类型的累计次数 */
  eventCounts: EventCounts;
  resetKey: number;
  toggle: () => void;
  setPlaying: (playing: boolean) => void;
  setBraking: (braking: boolean) => void;
  reset: () => void;
  clearStats: () => void;
  setRate: (rate: number) => void;
  setCameraMode: (mode: SimCameraMode) => void;
  setLane: (lane: number) => void;
  setParams: (patch: Partial<PhysicsParams>) => void;
  resetParams: () => void;
  advance: (seconds: number) => void;
  addEvents: (events: VehicleEvent[]) => void;
  pushSpeedSample: (kmh: number, events?: VehicleEvent[]) => void;
}

/** 保留旧导出名，值来自共享的 SIM_PLAYBACK_RATES，避免两处漂移。 */
export const FREE_BODY_SIM_RATES = SIM_PLAYBACK_RATES;
/** 速度曲线采样上限：约 12 秒 @100ms，足够观察一次换道或出弯过程。 */
export const SPEED_HISTORY_LIMIT = 120;
/** 事件列表上限：控制面板只展示最近几条，保留 100 条足够回溯一次出弯过程。 */
/** 事件列表上限：控制面板只展示最近几条，保留 100 条足够回溯一次出弯过程。 */
export const EVENT_LIMIT = 100;

/** 事件列表滚动裁剪：addEvents 与速度采样携带事件时共用，保证上限逻辑一致。 */
export function appendTrackedEvents(current: VehicleEvent[], incoming: VehicleEvent[]): VehicleEvent[] {
  const kept = Math.max(0, EVENT_LIMIT - incoming.length);
  const next = kept > 0 ? current.slice(-kept) : [];
  for (let index = Math.max(0, incoming.length - EVENT_LIMIT); index < incoming.length; index++) next.push(incoming[index]!);
  return next;
}

/** 事件日志只保留已登记类型；未登记或被损坏的批次项不能挤掉真实事件。 */
export function trackedVehicleEvents(events: VehicleEvent[]): VehicleEvent[] {
  return events.filter((event) => Boolean(event) && typeof event === "object"
    && TRACKED_EVENT_TYPES.includes(event.type));
}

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
  peakSpeed: 0,
  eventCounts: emptyEventCounts(),
  resetKey: 0,
  toggle: () => set((state) => ({ playing: !state.playing })),
  setPlaying: (playing) => set((state) => typeof playing !== "boolean" || state.playing === playing ? state : { playing }),
  setBraking: (braking) => set((state) => typeof braking !== "boolean" || state.braking === braking ? state : { braking }),
  reset: () => set((state) => ({ playing: false, braking: false, time: 0, telemetry: null, events: [], speedHistory: [], speedMarkers: [], peakSpeed: 0, eventCounts: emptyEventCounts(), resetKey: state.resetKey + 1 })),
  // 只清空统计（峰值/事件/曲线），不复位车辆位姿或行驶时长，便于分段比较调参。
  clearStats: () => set((state) => ({
    peakSpeed: 0,
    eventCounts: emptyEventCounts(),
    events: [],
    speedHistory: [],
    speedMarkers: [],
  })),
  setRate: (rate) => set((state) => FREE_BODY_SIM_RATES.includes(rate as typeof FREE_BODY_SIM_RATES[number]) && state.rate !== rate ? { rate } : state),
  setCameraMode: (cameraMode) => set((state) =>
    cameraMode !== "orbit" && cameraMode !== "follow" && cameraMode !== "onboard" || state.cameraMode === cameraMode
      ? state
      : { cameraMode },
  ),
  setLane: (lane) => set((state) => {
    if (!Number.isFinite(lane)) return state;
    const next = Math.max(0, Math.min(LANE_COUNT - 1, Math.round(lane)));
    return state.lane === next ? state : { lane: next };
  }),
  setParams: (patch) => set((state) => {
    let params: PhysicsParams | null = null;
    for (const key in patch) {
      if (!Object.prototype.hasOwnProperty.call(patch, key)) continue;
      const paramKey = key as keyof PhysicsParams;
      const value = patch[paramKey];
      if (typeof value !== "number" || !Number.isFinite(value)) continue;
      if (!Object.prototype.hasOwnProperty.call(PHYSICS_PARAM_LIMITS, paramKey)) continue;
      const clamped = clampPhysicsParam(paramKey, value);
      if (clamped === null) continue;
      if (clamped === state.params[paramKey]) continue;
      if (!params) params = { ...state.params };
      params[paramKey] = clamped;
    }
    return params ? { params } : state;
  }),
  resetParams: () => set((state) => {
    for (const key in DEFAULT_PHYSICS_PARAMS) {
      if (!Object.prototype.hasOwnProperty.call(DEFAULT_PHYSICS_PARAMS, key)) continue;
      const paramKey = key as keyof PhysicsParams;
      if (state.params[paramKey] !== DEFAULT_PHYSICS_PARAMS[paramKey]) return { params: { ...DEFAULT_PHYSICS_PARAMS } };
    }
    return state;
  }),
  // Callers pass simulated seconds, already scaled by the selected rate.
  // A non-finite or negative step would poison the timer and never recover.
  // Restored/persisted time can itself be corrupt; treat it as a fresh clock so the next valid step recovers.
  advance: (seconds) => set((state) => {
    if (!Number.isFinite(seconds) || seconds < 0) return state;
    const base = Number.isFinite(state.time) && state.time >= 0 ? state.time : 0;
    // 极大有限时间步相加仍可能溢出成 Infinity，污染后续所有采样与统计；钳到有限上限。
    const sum = base + seconds;
    const time = Number.isFinite(sum) ? sum : Number.MAX_VALUE;
    return time === state.time ? state : { time };
  }),
  addEvents: (events) => set((state) => {
    if (!Array.isArray(events) || !events.length) return state;
    // 统计数组可能来自恢复的状态；损坏容器会让 slice/length 抛错中断事件上报。
    const current = Array.isArray(state.events) ? state.events : [];
    const incoming = trackedVehicleEvents(events);
    if (incoming.length === 0) return state;
    return { events: appendTrackedEvents(current, incoming), eventCounts: addEventCounts(state.eventCounts, incoming) };
  }),
  pushSpeedSample: (kmh, newEvents) => set((state) => {
    // 事件批次可能来自外部上报或持久化数据；非数组统一按无事件处理，
    // 避免 .length/.slice 抛错中断速度采样。
    const incomingEvents = Array.isArray(newEvents) ? newEvents : null;
    const hasEvents = !!incomingEvents?.length;
    // 速度采样只允许非负有限值：负数与 NaN/Infinity 一样无法用于曲线或峰值，
    // 但仍需保留同批事件上报，否则会漏掉真实事件。
    const finite = Number.isFinite(kmh) && kmh >= 0;
    if (!finite && !hasEvents) return state;
    // 外部恢复的状态可能带着损坏的峰值：NaN 会让比较永远失败，负值则会让首个有效采样被漏掉。
    // 把这样的峰值当作尚未采样，下一次有效速度即可恢复统计。
    const validPeak = Number.isFinite(state.peakSpeed) && state.peakSpeed >= 0 ? state.peakSpeed : 0;
    const peakSpeed = finite && kmh > validPeak ? kmh : validPeak;
    // 与 addEvents 一致，恢复态里的损坏数组按空统计处理，避免 slice/map 抛错。
    const baseHistory = Array.isArray(state.speedHistory) ? state.speedHistory : [];
    const baseEvents = Array.isArray(state.events) ? state.events : [];
    const baseMarkers = Array.isArray(state.speedMarkers) ? state.speedMarkers : [];
    // 只有真正写入了有限采样才滚动历史；非有限采样只携带事件时历史不动，
    // 标记也不应位移，否则会指向错误的曲线采样点。
    const rolling = finite && baseHistory.length >= SPEED_HISTORY_LIMIT;
    const history = rolling
      ? baseHistory.slice(1)
      : baseHistory.slice();
    if (finite) history.push(kmh);
    let events = baseEvents;
    let markers = baseMarkers;
    let markersChanged = false;
    if (rolling) {
      let firstAlive = 0;
      while (firstAlive < markers.length && markers[firstAlive]!.index === 0) firstAlive++;
      if (firstAlive > 0) {
        markers = markers.slice(firstAlive).map((marker) => ({ index: marker.index - 1, type: marker.type }));
        markersChanged = true;
      } else if (markers.length > 0) {
        markers = markers.map((marker) => ({ index: marker.index - 1, type: marker.type }));
        markersChanged = true;
      }
    }
    if (hasEvents) {
      const incoming = trackedVehicleEvents(incomingEvents!);
      if (incoming.length > 0) {
        events = appendTrackedEvents(baseEvents, incoming);
        // 同一节流窗口的事件都归到刚写入（或最后一个）采样点，与曲线位置一一对应
        const sampleIndex = history.length - 1;
        if (sampleIndex >= 0) {
          if (!markersChanged) markers = markers.slice();
          for (let index = 0; index < incoming.length; index++) {
            const event = incoming[index]!;
            markers.push({ index: sampleIndex, type: event.type });
          }
          markersChanged = true;
        }
      }
    }
    if (markers.length > EVENT_LIMIT) {
      markers = markers.slice(-EVENT_LIMIT);
      markersChanged = true;
    }
    return {
      speedHistory: finite ? history : baseHistory,
      speedMarkers: markersChanged ? markers : baseMarkers,
      peakSpeed,
      events,
      eventCounts: hasEvents ? addEventCounts(state.eventCounts, trackedVehicleEvents(incomingEvents!)) : state.eventCounts,
    };
  }),
}));
