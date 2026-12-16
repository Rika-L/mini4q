import { describe, expect, it } from "vitest";
import { addEventCounts, appendTrackedEvents, emptyEventCounts, EVENT_LIMIT, SPEED_HISTORY_LIMIT, trackedVehicleEvents, useFreeBodySimStore } from "./sim-freebody-store";
import { DEFAULT_PHYSICS_PARAMS, PHYSICS_PARAM_LIMITS, PHYSICS_PARAM_UI_RANGES } from "@/sim3d/freebody-types";

describe("free body sim store", () => {
  it("trackedVehicleEvents keeps only valid registered events and preserves order", () => {
    const wall = { type: "wall", t: 1 } as never;
    const landing = { type: "landing", t: 2 } as never;
    const events = [null as never, wall, undefined as never, { type: "unknown", t: 3 } as never, "wall" as never, landing];
    expect(trackedVehicleEvents(events)).toEqual([wall, landing]);
  });

  it("appendTrackedEvents keeps the newest events within the shared limit", () => {
    const current = Array.from({ length: EVENT_LIMIT }, (_, index) => ({ type: "wall", t: index }) as never);
    const incoming = [{ type: "landing", t: 1000 }, { type: "offtrack", t: 1001 }] as never[];
    const next = appendTrackedEvents(current, incoming);

    expect(next).toHaveLength(EVENT_LIMIT);
    expect(next.slice(-2)).toEqual(incoming);
    expect(current).toHaveLength(EVENT_LIMIT);
    expect(current.at(-1)).toMatchObject({ t: EVENT_LIMIT - 1 });
  });

  it("appendTrackedEvents returns only the newest batch when it exceeds the limit", () => {
    const incoming = Array.from({ length: EVENT_LIMIT + 3 }, (_, index) => ({ type: "wall", t: index }) as never);
    expect(appendTrackedEvents([], incoming)).toEqual(incoming.slice(-EVENT_LIMIT));
  });

  it("event-only samples before any speed do not churn the marker array", () => {
    const store = useFreeBodySimStore;
    store.getState().reset();
    const before = store.getState();

    store.getState().pushSpeedSample(Number.NaN, [{ type: "wall", t: 1 } as never]);

    const after = store.getState();
    expect(after.speedMarkers).toBe(before.speedMarkers);
    expect(after.events).not.toBe(before.events);
    expect(after.eventCounts.wall).toBe(before.eventCounts.wall + 1);
  });

  it("事件计数每次返回新对象并忽略未跟踪的事件类型", () => {
    const first = emptyEventCounts();
    const second = emptyEventCounts();
    expect(first).not.toBe(second);
    const next = addEventCounts(first, [
      { type: "wall", t: 1 } as never,
      { type: "wall", t: 2 } as never,
      { type: "unknown", t: 3 } as never,
    ]);
    expect(next.wall).toBe(2);
    expect(first.wall).toBe(0);
    expect(next).not.toBe(first);
    expect(addEventCounts(first, [])).toBe(first);
  });

  it("事件批次含 null 或非对象项时安全跳过，不抛异常", () => {
    const counts = emptyEventCounts();
    const next = addEventCounts(counts, [null as never, undefined as never, "wall" as never, { type: "wall", t: 1 } as never]);
    expect(next.wall).toBe(1);
    expect(counts.wall).toBe(0);
  });

  it("恢复的损坏计数基线不污染累计统计", () => {
    const corrupted = { wall: Number.NaN, airborne: -2, landing: undefined, offtrack: 5 } as never;
    const next = addEventCounts(corrupted, [
      { type: "wall", t: 1 } as never,
      { type: "airborne", t: 2 } as never,
      { type: "landing", t: 3 } as never,
      { type: "offtrack", t: 4 } as never,
    ]);
    expect(next.wall).toBe(1);
    expect(next.airborne).toBe(1);
    expect(next.landing).toBe(1);
    expect(next.offtrack).toBe(6);
    expect(Number.isFinite(next.wall)).toBe(true);
  });

  it("损坏的非数组事件批次不改变统计与采样状态", () => {
    const counts = emptyEventCounts();
    expect(addEventCounts(counts, null as never)).toBe(counts);
    expect(addEventCounts(counts, { length: 2 } as never)).toBe(counts);

    const store = useFreeBodySimStore;
    store.getState().reset();
    store.getState().pushSpeedSample(30);
    const before = store.getState();
    expect(() => store.getState().addEvents(null as never)).not.toThrow();
    expect(() => store.getState().addEvents({ length: 3 } as never)).not.toThrow();
    expect(() => store.getState().pushSpeedSample(40, null as never)).not.toThrow();
    expect(() => store.getState().pushSpeedSample(40, { length: 2 } as never)).not.toThrow();
    const after = store.getState();
    expect(after.events).toBe(before.events);
    expect(after.eventCounts).toBe(before.eventCounts);
    expect(after.speedHistory).toEqual([30, 40, 40]);
    expect(after.speedMarkers).toEqual([]);
  });

  it("clears the braking state when the simulation is reset", () => {
    const store = useFreeBodySimStore;
    store.getState().setBraking(true);
    expect(store.getState().braking).toBe(true);
    store.getState().reset();
    expect(store.getState().braking).toBe(false);
    expect(store.getState().playing).toBe(false);
  });

  it("ignores non-finite physics parameter updates", () => {
    const store = useFreeBodySimStore;
    store.getState().resetParams();
    store.getState().setParams({ engineForce: 2.5, wheelGrip: Number.NaN });
    expect(store.getState().params.engineForce).toBe(2.5);
    expect(store.getState().params.wheelGrip).toBe(DEFAULT_PHYSICS_PARAMS.wheelGrip);
  });

  it("ignores unknown physics parameter keys", () => {
    const store = useFreeBodySimStore;
    store.getState().resetParams();
    const before = store.getState().params;
    store.getState().setParams({ bogus: 42 } as never);
    expect(store.getState().params).toBe(before);
  });

  it("ignores prototype-chain keys in physics parameter patches", () => {
    const store = useFreeBodySimStore;
    store.getState().resetParams();
    const before = store.getState().params;
    for (const key of ["__proto__", "constructor", "toString"]) {
      store.getState().setParams({ [key]: 5 } as never);
    }
    expect(store.getState().params).toBe(before);
  });

  it("setParams 无有效变化时保留参数引用，避免唤醒订阅者", () => {
    const store = useFreeBodySimStore;
    store.getState().resetParams();
    const before = store.getState().params;
    store.getState().setParams({ engineForce: before.engineForce, maxSpeed: Number.NaN });
    expect(store.getState().params).toBe(before);
  });

  it("已经是默认调参时 resetParams 不产生新状态", () => {
    const store = useFreeBodySimStore;
    store.getState().resetParams();
    const before = store.getState();
    store.getState().resetParams();
    expect(store.getState()).toBe(before);
    store.getState().setParams({ engineForce: before.params.engineForce + 0.1 });
    store.getState().resetParams();
    expect(store.getState().params).toEqual(DEFAULT_PHYSICS_PARAMS);
  });

  it("重复设置同一标量不触发状态变化", () => {
    const store = useFreeBodySimStore;
    store.getState().reset();
    const before = store.getState();
    store.getState().setRate(before.rate);
    store.getState().setCameraMode(before.cameraMode);
    store.getState().setLane(before.lane);
    store.getState().setBraking(before.braking);
    expect(store.getState()).toBe(before);
  });

  it("标量设置器忽略畸形布尔与相机模式", () => {
    const store = useFreeBodySimStore;
    store.getState().reset();
    const before = store.getState();
    store.getState().setPlaying(true);
    store.getState().setPlaying("yes" as never);
    expect(store.getState().playing).toBe(true);
    store.getState().setBraking("yes" as never);
    expect(store.getState().braking).toBe(false);
    for (const mode of [null, "bad", 42] as never[]) store.getState().setCameraMode(mode);
    expect(store.getState().cameraMode).toBe(before.cameraMode);
    store.getState().setCameraMode("follow");
    expect(store.getState().cameraMode).toBe("follow");
  });

  it("setLane 忽略非有限车道", () => {
    const store = useFreeBodySimStore;
    store.getState().reset();
    store.getState().setLane(2);
    const before = store.getState();
    for (const lane of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      store.getState().setLane(lane);
    }
    expect(store.getState()).toBe(before);
    expect(store.getState().lane).toBe(2);
  });

  it("setRate 只接受预设倍率", () => {
    const store = useFreeBodySimStore;
    store.getState().reset();
    const before = store.getState();
    for (const rate of [Number.NaN, 0, 1.5, -2]) store.getState().setRate(rate);
    expect(store.getState()).toBe(before);
    store.getState().setRate(2);
    expect(store.getState().rate).toBe(2);
  });

  it("advance 忽略非有限与负时间步", () => {
    const store = useFreeBodySimStore;
    store.getState().reset();
    store.getState().advance(1.5);
    expect(store.getState().time).toBe(1.5);
    const before = store.getState();
    store.getState().advance(Number.NaN);
    store.getState().advance(Number.POSITIVE_INFINITY);
    store.getState().advance(-1);
    expect(store.getState()).toBe(before);
  });

  it("恢复的畸形时间被下一次有效步进修正", () => {
    const store = useFreeBodySimStore;
    for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, -3]) {
      store.getState().reset();
      store.setState({ time: bad });
      store.getState().advance(2);
      expect(store.getState().time).toBe(2);
    }
  });

  it("极大有限时间步累加不产生 Infinity", () => {
    const store = useFreeBodySimStore;
    store.getState().reset();
    store.setState({ time: Number.MAX_VALUE });
    store.getState().advance(Number.MAX_VALUE);
    expect(Number.isFinite(store.getState().time)).toBe(true);
  });

  it("clamps physics parameter updates to their supported range", () => {
    const store = useFreeBodySimStore;
    store.getState().resetParams();
    store.getState().setParams({ maxSpeed: 500, wallFriction: -3 });
    expect(store.getState().params.maxSpeed).toBe(50);
    expect(store.getState().params.wallFriction).toBe(0);
  });

  it("keeps every default parameter inside its supported range", () => {
    for (const key of Object.keys(DEFAULT_PHYSICS_PARAMS) as Array<keyof typeof DEFAULT_PHYSICS_PARAMS>) {
      const value = DEFAULT_PHYSICS_PARAMS[key];
      const [min, max] = PHYSICS_PARAM_LIMITS[key];
      expect(value, key).toBeGreaterThanOrEqual(min);
      expect(value, key).toBeLessThanOrEqual(max);
    }
  });

  it("keeps slider ranges inside the safety limits and defaults inside the sliders", () => {
    for (const key of Object.keys(PHYSICS_PARAM_UI_RANGES) as Array<keyof typeof PHYSICS_PARAM_UI_RANGES>) {
      const [uiMin, uiMax] = PHYSICS_PARAM_UI_RANGES[key]!;
      const [safeMin, safeMax] = PHYSICS_PARAM_LIMITS[key];
      expect(uiMin, `${key} slider min`).toBeGreaterThanOrEqual(safeMin);
      expect(uiMax, `${key} slider max`).toBeLessThanOrEqual(safeMax);
      const value = DEFAULT_PHYSICS_PARAMS[key];
      expect(value, `${key} default in slider`).toBeGreaterThanOrEqual(uiMin);
      expect(value, `${key} default in slider`).toBeLessThanOrEqual(uiMax);
    }
  });

  it("调校面板用到的每个参数都有滑块范围", () => {
    const tuned = ["maxSpeed", "engineForce", "wheelGrip", "lateralGripMu", "frictionCircleStrength", "wallAssist", "wallFriction", "brakeForce"] as const;
    for (const key of tuned) {
      expect(PHYSICS_PARAM_UI_RANGES[key], `${key} 缺少滑块范围`).toBeDefined();
    }
  });

  it("addEvents 只保留最近 100 条事件", () => {
    const store = useFreeBodySimStore;
    store.getState().reset();
    const events = Array.from({ length: 150 }, (_, index) => ({
      type: "wall" as const,
      t: index,
      speed: 0,
      position: { x: 0, y: 0, z: 0 },
      uid: "",
      magnitude: 0,
    }));
    store.getState().addEvents(events);
    const kept = store.getState().events;
    expect(kept).toHaveLength(EVENT_LIMIT);
    expect(kept[0]!.t).toBe(50);
    expect(kept[99]!.t).toBe(149);
  });

  it("addEvents 单批超过上限时只保留最后 100 条", () => {
    const store = useFreeBodySimStore;
    store.getState().reset();
    const events = Array.from({ length: 250 }, (_, index) => ({
      type: "wall" as const,
      t: index,
      speed: 0,
      position: { x: 0, y: 0, z: 0 },
      uid: "",
      magnitude: 0,
    }));
    store.getState().addEvents(events);
    expect(store.getState().events).toHaveLength(EVENT_LIMIT);
    expect(store.getState().events[0]!.t).toBe(150);
    expect(store.getState().events[99]!.t).toBe(249);
  });

  it("addEvents 忽略未登记的事件类型，不让其挤掉已登记事件", () => {
    const store = useFreeBodySimStore;
    store.getState().reset();
    const tracked = { type: "wall" as const, t: 1, speed: 0, position: { x: 0, y: 0, z: 0 }, uid: "" };
    store.getState().addEvents([tracked]);
    const before = store.getState().events;
    store.getState().addEvents([{ type: "untracked", t: 2, speed: 0, position: { x: 0, y: 0, z: 0 }, uid: "" } as never]);
    expect(store.getState().events).toEqual(before);
    expect(store.getState().eventCounts.wall).toBe(1);
  });

  it("speedHistory 按上限滚动并忽略非有限值", () => {
    const store = useFreeBodySimStore;
    store.getState().reset();
    for (let index = 0; index < SPEED_HISTORY_LIMIT + 10; index++) store.getState().pushSpeedSample(index);
    store.getState().pushSpeedSample(Number.NaN);
    const history = store.getState().speedHistory;
    expect(history).toHaveLength(SPEED_HISTORY_LIMIT);
    expect(history[0]).toBe(10);
    expect(history[history.length - 1]).toBe(SPEED_HISTORY_LIMIT + 9);
    store.getState().reset();
    expect(store.getState().speedHistory).toHaveLength(0);
  });

  it("速度采样携带事件时同批更新，避免事件与曲线错帧", () => {
    const store = useFreeBodySimStore;
    store.getState().reset();
    const event = {
      type: "wall" as const,
      t: 1,
      speed: 12,
      position: { x: 0, y: 0, z: 0 },
      uid: "piece-1",
      magnitude: 0,
    };
    store.getState().pushSpeedSample(43.2, [event]);
    expect(store.getState().speedHistory).toEqual([43.2]);
    expect(store.getState().events).toEqual([event]);
    expect(store.getState().speedMarkers).toEqual([{ index: 0, type: "wall" }]);

    store.getState().pushSpeedSample(Number.NaN, [event]);
    expect(store.getState().speedHistory).toEqual([43.2]);
    expect(store.getState().events).toHaveLength(2);
    expect(store.getState().speedMarkers.filter((marker) => marker.type === "wall")).toHaveLength(2);
  });

  it("速度采样只为受跟踪的事件类型生成标记", () => {
    const store = useFreeBodySimStore;
    store.getState().reset();
    store.getState().pushSpeedSample(12, [
      { type: "wall", t: 1 } as never,
      { type: "unknown", t: 2 } as never,
    ]);
    expect(store.getState().speedMarkers).toEqual([{ index: 0, type: "wall" }]);
  });

  it("速度曲线滚动时事件标记跟随对应采样点", () => {
    const store = useFreeBodySimStore;
    store.getState().reset();
    for (let index = 0; index < SPEED_HISTORY_LIMIT; index++) store.getState().pushSpeedSample(index);
    const offtrack = {
      type: "offtrack" as const,
      t: 12,
      speed: 20,
      position: { x: 0, y: 0, z: 0 },
      uid: "piece-9",
    };
    store.getState().pushSpeedSample(21, [offtrack]);
    expect(store.getState().speedMarkers).toEqual([{ index: SPEED_HISTORY_LIMIT - 1, type: "offtrack" }]);
    store.getState().pushSpeedSample(22);
    expect(store.getState().speedMarkers).toEqual([{ index: SPEED_HISTORY_LIMIT - 2, type: "offtrack" }]);
  });

  it("滚动且无事件时复用空的速度标记数组", () => {
    const store = useFreeBodySimStore;
    store.getState().reset();
    for (let index = 0; index < SPEED_HISTORY_LIMIT; index++) store.getState().pushSpeedSample(index);
    const markers = store.getState().speedMarkers;
    expect(markers).toHaveLength(0);
    store.getState().pushSpeedSample(22);
    expect(store.getState().speedMarkers).toBe(markers);
  });

  it("非有限采样携带事件时不滚动历史或移动已有标记", () => {
    const store = useFreeBodySimStore;
    store.getState().reset();
    for (let index = 0; index < SPEED_HISTORY_LIMIT; index++) store.getState().pushSpeedSample(index);
    const first = {
      type: "wall" as const,
      t: 1,
      speed: 10,
      position: { x: 0, y: 0, z: 0 },
      uid: "piece-1",
    };
    store.getState().pushSpeedSample(21, [first]);
    const history = store.getState().speedHistory;
    const markers = store.getState().speedMarkers;
    const second = { ...first, t: 2 };
    store.getState().pushSpeedSample(Number.NaN, [second]);
    expect(store.getState().speedHistory).toBe(history);
    expect(store.getState().speedMarkers.slice(0, markers.length)).toEqual(markers);
    expect(store.getState().speedMarkers.at(-1)).toEqual({ index: SPEED_HISTORY_LIMIT - 1, type: "wall" });
  });

  it("记录本次重置以来的最高车速并随重置清零", () => {
    const store = useFreeBodySimStore;
    store.getState().reset();
    expect(store.getState().peakSpeed).toBe(0);
    store.getState().pushSpeedSample(42);
    store.getState().pushSpeedSample(18);
    expect(store.getState().peakSpeed).toBe(42);
    store.getState().pushSpeedSample(Number.NaN);
    expect(store.getState().peakSpeed).toBe(42);
    store.getState().reset();
    expect(store.getState().peakSpeed).toBe(0);
  });

  it("恢复的非有限峰值被下一次有效采样纠正", () => {
    const store = useFreeBodySimStore;
    store.getState().reset();
    for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, -5]) {
      store.setState({ peakSpeed: bad });
      store.getState().pushSpeedSample(12);
      expect(store.getState().peakSpeed).toBe(12);
    }
  });

  it("negative speed samples are not recorded in the bounded speed history", () => {
    const store = useFreeBodySimStore;
    store.getState().reset();
    for (let index = 0; index < SPEED_HISTORY_LIMIT + 5; index++) {
      store.getState().pushSpeedSample(-1);
    }
    expect(store.getState().speedHistory).toEqual([]);
  });

  it("恢复的损坏统计数组不使事件上报抛异常", () => {
    const store = useFreeBodySimStore;
    const event = { type: "wall", t: 1, speed: 10, position: { x: 0, y: 0, z: 0 }, uid: "" } as never;
    for (const bad of [null, undefined, 42, { length: 3 }]) {
      store.setState({ events: bad as never, speedHistory: bad as never, speedMarkers: bad as never });
      expect(() => store.getState().addEvents([event])).not.toThrow();
      expect(() => store.getState().pushSpeedSample(30, [event])).not.toThrow();
      expect(Array.isArray(store.getState().events)).toBe(true);
      expect(Array.isArray(store.getState().speedHistory)).toBe(true);
      expect(Array.isArray(store.getState().speedMarkers)).toBe(true);
    }
  });

  it("累计本次各事件类型次数并随重置清零", () => {
    const store = useFreeBodySimStore;
    store.getState().reset();
    const event = (type: "wall" | "airborne" | "landing" | "offtrack", t: number) => ({
      type, t, speed: 0, position: { x: 0, y: 0, z: 0 }, uid: "",
    });
    const before = store.getState().eventCounts;
    store.getState().addEvents([event("wall", 1), event("wall", 2), event("airborne", 3)]);
    expect(store.getState().eventCounts).toEqual({ wall: 2, airborne: 1, landing: 0, offtrack: 0 });
    expect(before).toEqual({ wall: 0, airborne: 0, landing: 0, offtrack: 0 });
    store.getState().pushSpeedSample(20, [event("offtrack", 4), event("landing", 5)]);
    expect(store.getState().eventCounts).toEqual({ wall: 2, airborne: 1, landing: 1, offtrack: 1 });
    store.getState().reset();
    expect(store.getState().eventCounts).toEqual({ wall: 0, airborne: 0, landing: 0, offtrack: 0 });
  });

  it("clearStats 只清统计，保留车辆位姿与时长", () => {
    const store = useFreeBodySimStore;
    store.getState().reset();
    store.getState().setLane(3);
    store.getState().advance(12);
    store.getState().pushSpeedSample(42, [{ type: "wall", t: 1, speed: 42, position: { x: 0, y: 0, z: 0 }, uid: "" }]);
    const before = store.getState();
    store.getState().clearStats();
    const after = store.getState();
    expect(after.peakSpeed).toBe(0);
    expect(after.eventCounts).toEqual({ wall: 0, airborne: 0, landing: 0, offtrack: 0 });
    expect(after.events).toEqual([]);
    expect(after.speedHistory).toEqual([]);
    expect(after.speedMarkers).toEqual([]);
    expect(after.time).toBe(before.time);
    expect(after.lane).toBe(before.lane);
    expect(after.telemetry).toBe(before.telemetry);
    expect(after.resetKey).toBe(before.resetKey);
  });
});
