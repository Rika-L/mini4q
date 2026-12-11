"use client";

import { create } from "zustand";
import { DEFAULT_PHYSICS_PARAMS, type PhysicsParams, type SimCameraMode, type VehicleEvent, type VehicleTelemetry } from "@/sim3d/freebody-types";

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
}

export const FREE_BODY_SIM_RATES = [0.5, 1, 2] as const;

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
  resetKey: 0,
  toggle: () => set((state) => ({ playing: !state.playing })),
  setPlaying: (playing) => set({ playing }),
  setBraking: (braking) => set({ braking }),
  reset: () => set((state) => ({ playing: false, braking: false, time: 0, telemetry: null, events: [], resetKey: state.resetKey + 1 })),
  setRate: (rate) => set({ rate }),
  setCameraMode: (cameraMode) => set({ cameraMode }),
  setLane: (lane) => set({ lane: Math.max(0, Math.min(4, Math.round(lane))) }),
  setParams: (patch) => set((state) => ({ params: { ...state.params, ...patch } })),
  resetParams: () => set({ params: { ...DEFAULT_PHYSICS_PARAMS } }),
  // Callers pass simulated seconds, already scaled by the selected rate.
  advance: (seconds) => set((state) => ({ time: state.time + seconds })),
  addEvents: (events) => set((state) => (events.length ? { events: [...state.events, ...events].slice(-100) } : state)),
}));
