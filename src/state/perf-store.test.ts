import { beforeEach, describe, expect, it } from "vitest";
import { measurePrepare, recentWindowStart, recordDraw, reportFrameIntervals, summarizeWindow, usePerfStore } from "./perf-store";

describe("绘制耗时滑窗", () => {
  beforeEach(() => usePerfStore.getState().reset());

  it("summarizeWindow returns an independent summary without mutating the source", () => {
    const values = [10, 30, 20, 50, 40];
    const source = [...values];
    const summary = summarizeWindow(values, values.length);

    expect(summary).toEqual({ avg: 30, p95: 50 });
    expect(values).toEqual(source);
    expect(summarizeWindow([], 0)).toEqual({ avg: 0, p95: 0 });
  });

  it("summarizeWindow follows the ring-buffer start offset", () => {
    const ring = [50, 40, 10, 20, 30];
    expect(summarizeWindow(ring, 3, 2)).toEqual({ avg: 20, p95: 30 });
  });

  it("重复设置同一视图和渲染器不触发状态变化", () => {
    const before = usePerfStore.getState();
    before.setViewMode(before.viewMode);
    before.setRendererId(before.rendererId);
    expect(usePerfStore.getState()).toBe(before);
  });

  it("按最近 60 次绘制统计均值与 P95，滑窗滚动后淘汰旧值", () => {
    for (let index = 1; index <= 100; index++) recordDraw(index, "2d");
    const state = usePerfStore.getState();
    const window = Array.from({ length: 60 }, (_, index) => 41 + index);
    const sorted = [...window].sort((a, b) => a - b);
    const expectedAvg = window.reduce((sum, value) => sum + value, 0) / window.length;
    const expectedP95 = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))]!;

    expect(state.drawMs).toBe(100);
    expect(state.drawCount).toBe(100);
    expect(state.avgDrawMs).toBeCloseTo(expectedAvg);
    expect(state.p95DrawMs).toBe(expectedP95);
  });

  it("reset 后从空窗重新统计", () => {
    recordDraw(10, "2d");
    recordDraw(20, "2d");
    usePerfStore.getState().reset();
    recordDraw(5, "3d");
    const state = usePerfStore.getState();
    expect(state.drawCount).toBe(1);
    expect(state.avgDrawMs).toBe(5);
    expect(state.p95DrawMs).toBe(5);
  });

  it("帧间隔批量上报只取最近 60 帧统计", () => {
    const intervals = Array.from({ length: 100 }, (_, index) => index + 1);
    reportFrameIntervals(intervals);
    const state = usePerfStore.getState();
    const window = intervals.slice(-60);
    const sorted = [...window].sort((a, b) => a - b);
    expect(state.frameMs).toBe(100);
    expect(state.avgFrameMs).toBeCloseTo(window.reduce((sum, value) => sum + value, 0) / window.length);
    expect(state.p95FrameMs).toBe(sorted[Math.floor(sorted.length * 0.95)]!);
    expect(state.fps).toBeCloseTo(1000 / state.avgFrameMs);
  });

  it("上报复用数组时只统计指定数量的有效帧", () => {
    const buffer = new Array<number>(120).fill(999);
    for (let index = 0; index < 30; index++) buffer[index] = index + 1;
    reportFrameIntervals(buffer, 30);
    const state = usePerfStore.getState();
    const window = buffer.slice(0, 30);
    const sorted = [...window].sort((a, b) => a - b);
    expect(state.frameMs).toBe(30);
    expect(state.avgFrameMs).toBeCloseTo(window.reduce((sum, value) => sum + value, 0) / window.length);
    expect(state.p95FrameMs).toBe(sorted[Math.floor(sorted.length * 0.95)]!);
  });

  it("上报数量超过 60 帧时只统计最近 60 帧", () => {
    const intervals = Array.from({ length: 120 }, (_, index) => index + 1);
    reportFrameIntervals(intervals);
    const state = usePerfStore.getState();
    const window = intervals.slice(-60);
    const sorted = [...window].sort((a, b) => a - b);
    expect(state.frameMs).toBe(120);
    expect(state.avgFrameMs).toBeCloseTo(window.reduce((sum, value) => sum + value, 0) / window.length);
    expect(state.p95FrameMs).toBe(sorted[Math.floor(sorted.length * 0.95)]!);
  });

  it("recentWindowStart 对超出窗口的上报数返回最近窗口的起点", () => {
    expect(recentWindowStart(120, 60)).toEqual({ start: 60, length: 60 });
    expect(recentWindowStart(30, 60)).toEqual({ start: 0, length: 30 });
    expect(recentWindowStart(0, 60)).toEqual({ start: 0, length: 0 });
    expect(recentWindowStart(Number.NaN, 60)).toEqual({ start: 0, length: 0 });
  });

  it("帧间隔含非有限值时整批忽略，不污染 fps", () => {
    recordDraw(10, "2d");
    const before = usePerfStore.getState();
    reportFrameIntervals([16, 17, Number.NaN]);
    reportFrameIntervals([16, -1, 17]);
    expect(usePerfStore.getState()).toBe(before);
  });

  it("上报数量非有限或负数时整批忽略，不抛异常", () => {
    expect(() => reportFrameIntervals([16, 17], Number.NaN)).not.toThrow();
    expect(() => reportFrameIntervals([16, 17], -1)).not.toThrow();
    expect(usePerfStore.getState().active).toBe(false);
    // 小数数量向下取整，与 recentWindowStart 的口径一致
    reportFrameIntervals([16, 17], 2.7);
    expect(usePerfStore.getState().frameMs).toBe(17);
  });

  it("上报数量超过数组长度时按实际元素数统计", () => {
    usePerfStore.getState().reset();
    reportFrameIntervals([16, 20], 120);
    const state = usePerfStore.getState();
    expect(state.frameMs).toBe(20);
    expect(state.avgFrameMs).toBeCloseTo(18);
    expect(state.fps).toBeCloseTo(1000 / 18);
  });

  it("超过窗口时只校验最近的帧，旧区间的非法值不影响统计", () => {
    const buffer = new Array<number>(120).fill(16);
    buffer[0] = Number.NaN;
    buffer[59] = -1;
    const before = usePerfStore.getState();
    reportFrameIntervals(buffer, 120);
    const state = usePerfStore.getState();
    expect(state).not.toBe(before);
    expect(state.frameMs).toBe(16);
    expect(state.avgFrameMs).toBeCloseTo(16);
    expect(state.fps).toBeCloseTo(62.5);
  });

  it("帧间隔容器非法时整批忽略，不抛 TypeError", () => {
    for (const bad of [null, undefined, {}, { length: Number.NaN }]) {
      expect(() => reportFrameIntervals(bad as never)).not.toThrow();
      expect(() => usePerfStore.getState().reportFrames(bad as never, 3)).not.toThrow();
    }
    expect(usePerfStore.getState().active).toBe(false);
  });

  it("单次绘制耗时非法时忽略，不污染滑窗", () => {
    recordDraw(10, "2d");
    const before = usePerfStore.getState();
    for (const ms of [Number.NaN, Number.POSITIVE_INFINITY, -1]) recordDraw(ms, "2d");
    expect(usePerfStore.getState()).toBe(before);
    expect(Number.isFinite(usePerfStore.getState().avgDrawMs)).toBe(true);
  });

  it("场景构建指标非法时回退为 0，不写入 NaN", () => {
    usePerfStore.getState().setPrepare(12.5, 42, "jiangmen", "canvas");
    expect(usePerfStore.getState().prepareMs).toBe(12.5);
    expect(usePerfStore.getState().faces).toBe(42);
    for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, -1]) {
      usePerfStore.getState().setPrepare(bad, bad, "jiangmen", "canvas");
      expect(usePerfStore.getState().prepareMs).toBe(0);
      expect(usePerfStore.getState().faces).toBe(0);
    }
  });

  it("绘制耗时含极大有限值时分批均值保持有限，不溢出成 Infinity", () => {
    recordDraw(Number.MAX_VALUE, "2d");
    recordDraw(Number.MAX_VALUE, "2d");
    const state = usePerfStore.getState();
    expect(Number.isFinite(state.avgDrawMs)).toBe(true);
    expect(state.avgDrawMs).toBeGreaterThan(0);
  });
});

describe("measurePrepare", () => {
  it("只计时并返回结果，不在渲染期间写性能 store", () => {
    const before = usePerfStore.getState();
    const sample = measurePrepare(
      () => ({ faces: [1, 2, 3] }),
      (result) => result.faces.length,
    );

    expect(sample.result.faces).toEqual([1, 2, 3]);
    expect(sample.faces).toBe(3);
    expect(sample.prepareMs).toBeGreaterThanOrEqual(0);
    expect(usePerfStore.getState()).toBe(before);
  });
});
