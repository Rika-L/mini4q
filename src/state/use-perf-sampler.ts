"use client";

import { useEffect } from "react";
import { reportFrameIntervals } from "./perf-store";

/** 每 250ms 批量上报一次，避免每帧写 store 引发重渲染风暴 */
const REPORT_INTERVAL_MS = 250;
/** 本地缓冲上限：约 2 秒 @60fps，足够覆盖交互卡顿窗口 */
const MAX_INTERVALS = 120;

/**
 * 全局帧率采样器。挂载到编辑器根节点，用独立的 rAF 循环采集相邻帧的真实间隔。
 *
 * 与「绘制耗时」不同，这里测的是浏览器实际呈现节奏——固定视角缓存命中、
 * WebGL 视图、2D 拖拽都在这个循环里被覆盖。循环内只做时间戳运算和数组写入，
 * 每 250ms 才同步一次 store，因此采样器自身开销可忽略。
 */
export function usePerfSampler() {
  useEffect(() => {
    let rafId = 0;
    let last = performance.now();
    let lastReport = last;
    let intervals: number[] = [];

    const tick = (now: number) => {
      const delta = now - last;
      last = now;

      // 过滤后台标签页恢复等异常大间隔，避免污染帧率统计
      if (delta > 0 && delta < 1000) {
        intervals.push(delta);
        if (intervals.length > MAX_INTERVALS) intervals = intervals.slice(-MAX_INTERVALS);
      }

      if (now - lastReport >= REPORT_INTERVAL_MS && intervals.length) {
        reportFrameIntervals(intervals);
        lastReport = now;
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, []);
}
