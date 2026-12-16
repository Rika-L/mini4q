/**
 * 模拟运行时状态：模块级可变对象。
 *
 * React Compiler 会缓存组件闭包里的 zustand getState() 快照，
 * 导致物理循环读到过期的 playing 状态。这里用普通对象作为运行时真值来源：
 * React UI 通过 syncRuntime() 写入，useFrame 直接读取，互不干扰。
 */
export interface SimRuntime {
  playing: boolean;
  startedAt: number;
  speed: number;
  rate: number;
}

export const simRuntime: SimRuntime = {
  playing: false,
  startedAt: 0,
  speed: 0,
  rate: 1,
};

export function syncRuntime(playing: boolean, speed: number, rate: number): void {
  if (playing && !simRuntime.playing) simRuntime.startedAt = performance.now();
  if (!playing) simRuntime.startedAt = 0;
  simRuntime.playing = playing;
  simRuntime.speed = Number.isFinite(speed) ? speed : 0;
  // rate 可能来自外部调用；非有限或非正值会让 elapsedSeconds 变成 NaN/负值，
  // 回退到 1× 保持计时可用。
  simRuntime.rate = Number.isFinite(rate) && rate > 0 ? rate : 1;
}

export function elapsedSeconds(): number {
  if (!simRuntime.playing || simRuntime.startedAt === 0) return 0;
  return ((performance.now() - simRuntime.startedAt) / 1000) * simRuntime.rate;
}

