/**
 * 独立端到端验证：不读取、不复用 trustworthy.mjs 的任何判据或报告。
 *
 * 采样来源：页面内 requestAnimationFrame 回调逐帧读取 window.__sim3dE2E。
 * 绝对不从外部 setInterval 采样，也不把 3D 截图当作轨迹证据。
 *
 * 独立判据（阈值按动力学/几何设定，未为了让结果好看而放宽）：
 * 1. 瞬移：相邻采样间隔 dt 内，水平弦长 <= max(v_i, v_{i-1})*dt + 0.05m + 0.15*dt。
 *    车沿路径运动，弦长不可能超过同期速度给出的弧长上界；额外 0.05m 只覆盖浮点/定位量化。
 * 2. progress：必须非减（容差 1e-6m）。端点速度与区间平均速度会因 rAF/useFrame 交错而
 *    失真，故增量一致性只记录为诊断，不作为独立 pass/fail 判据；单调性仍严格判定。
 * 3. 高度：相邻帧 |Δy| <= 0.05m + 2.5m/s*dt。超过即为高度突跳/乱跳。
 * 4. 朝向：水平 forward 与水平位移夹角 >45° 连续 >=0.20s 且 >=6 帧，或 >60° 连续
 *    >=0.10s 且 >=3 帧，判为持续横置/反向；直角弯的瞬时过渡允许更短持续时间。
 * 5. 车道：采样期间目标车道距离 max <=0.20m、p99 <=0.10m，且最近车道为目标车道比例 >=95%。
 *    采样前等待换道过渡完全结束，因此过渡期的大距离不属于正常状态。
 * 6. 射线：miss 本身不必然失败，但 miss 且 |y-(hereY+0.05)| >0.15m 视为 miss 伴随高度异常；
 *    rayOriginY-hereY 必须约等于 2.0m。
 * 7. 按钮：赛道按钮 selector 先由 page.snapshot() 确认，再点击；每次切换后检查 aria-pressed、
 *    __sim3dE2E.lane、React store lane（能读到时）和遥测重置状态。
 */
const fs = await import("node:fs/promises");

const BASE_URL = "http://localhost:3100/simulator";
const REPORT_PATH = "E:/mini4qu-sim3d/tools/e2e/independent-report.json";
const RUN_SECONDS = 4.2;
const CAR_HEIGHT = 0.05;

// selector 由 page.snapshot() 中的 button "名称" + DOM title 双重确认。
const TRACKS = [
  { name: "星轨杯 · 霓虹回廊", selector: 'button[title="星轨杯 · 霓虹回廊"]' },
  { name: "幻影杯 · 螺旋迷宫", selector: 'button[title="幻影杯 · 螺旋迷宫"]' },
  { name: "峡谷杯 · 千折回响", selector: 'button[title="峡谷杯 · 千折回响"]' },
  { name: "巅峰杯 · 云端阶梯", selector: 'button[title="巅峰杯 · 云端阶梯"]' },
];
const LANES = [1, 2, 3, 4, 5];

const round = (value, digits = 4) => {
  if (!Number.isFinite(value)) return value;
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
};

function percentile(values, p) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const index = (sorted.length - 1) * p;
  const lo = Math.floor(index);
  const hi = Math.ceil(index);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (index - lo);
}

function stats(values, digits = 4) {
  if (!values.length) return { count: 0, max: null, p99: null, mean: null };
  return {
    count: values.length,
    max: round(Math.max(...values), digits),
    p99: round(percentile(values, 0.99), digits),
    mean: round(values.reduce((sum, value) => sum + value, 0) / values.length, digits),
  };
}

function horizontalAngleDeg(forward, dx, dz) {
  const fl = Math.hypot(forward[0], forward[2]);
  const dl = Math.hypot(dx, dz);
  if (fl < 1e-8 || dl < 1e-8) return null;
  const dot = (forward[0] * dx + forward[2] * dz) / (fl * dl);
  return (Math.acos(Math.max(-1, Math.min(1, dot))) * 180) / Math.PI;
}

function longestRun(frames, flags, threshold) {
  let best = null;
  let current = null;
  for (let i = 0; i < flags.length; i++) {
    const dt = i > 0 ? Math.max(0, frames[i].t - frames[i - 1].t) : 0;
    if (flags[i]) {
      if (!current) current = { start: i, end: i, time: 0, uid: frames[i].uid };
      current.end = i;
      current.time += dt;
      current.uid = frames[i].uid;
    } else if (current) {
      if (!best || current.time > best.time) best = current;
      current = null;
    }
  }
  if (current && (!best || current.time > best.time)) best = current;
  if (!best) return { frames: 0, seconds: 0 };
  return {
    frames: best.end - best.start + 1,
    seconds: round(best.time, 3),
    startFrame: best.start,
    endFrame: best.end,
    startT: round(frames[best.start].t, 3),
    endT: round(frames[best.end].t, 3),
    uid: best.uid ?? null,
    qualified: best.end - best.start + 1 >= threshold.frames && best.time >= threshold.seconds,
  };
}

function addFailure(list, failure) {
  // 保留足够多的证据点，避免后面的失败类型被前面的同类条目挤掉。
  if (list.length < 40) list.push(failure);
}

function analyze(frames, laneNumber) {
  const laneIndex = laneNumber - 1;
  const failures = [];
  const n = frames.length;
  const result = {
    frames: n,
    simDuration: n > 1 ? round(frames[n - 1].t - frames[0].t, 3) : 0,
    wallDuration: n > 1 ? round(frames[n - 1].raf - frames[0].raf, 3) : 0,
    progressStart: n ? round(frames[0].progress, 3) : null,
    progressEnd: n ? round(frames[n - 1].progress, 3) : null,
    speed: stats(frames.map((f) => f.speed), 3),
  };

  if (n < 30) {
    addFailure(failures, { type: "样本不足", value: n, limit: 30 });
    return { ...result, failures };
  }

  const teleports = [];
  const progressBackwards = [];
  const progressMismatch = [];
  const heightJumps = [];
  const headingAngles = [];
  const targetDistances = [];
  const missAnomalies = [];
  const rayOriginErrors = [];
  let nearestTargetCount = 0;
  let laneMismatchCount = 0;
  let missCount = 0;
  let maxDistanceSample = null;

  for (let i = 1; i < n; i++) {
    const prev = frames[i - 1];
    const cur = frames[i];
    const dt = cur.t - prev.t;
    if (!Number.isFinite(dt) || dt <= 0) {
      addFailure(failures, { type: "时间戳非递增", frame: i, t: cur.t, prevT: prev.t });
      continue;
    }
    if (cur.lane !== laneIndex) laneMismatchCount++;

    // 1. 位移上界
    const dx = cur.x - prev.x;
    const dz = cur.z - prev.z;
    const dy = cur.y - prev.y;
    const dxy = Math.hypot(dx, dz);
    const d3 = Math.hypot(dx, dy, dz);
    const expected = Math.max(cur.speed, prev.speed, 0) * dt;
    const moveLimit = expected + 0.05 + 0.15 * dt;
    teleports.push({ dxy, d3, expected, limit: moveLimit, ratio: dxy / Math.max(expected, 1e-6) });
    if (dxy > moveLimit) {
      addFailure(failures, {
        type: "位置瞬移", frame: i, t: round(cur.t, 3), uid: cur.uid,
        value: { dxy: round(dxy, 4), d3: round(d3, 4), expected: round(expected, 4), limit: round(moveLimit, 4) },
      });
    }

    // 2. progress 单调与增量一致性
    const dp = cur.progress - prev.progress;
    if (dp < -1e-6) {
      progressBackwards.push({ frame: i, dp: round(dp, 6), t: round(cur.t, 3), uid: cur.uid });
      addFailure(failures, { type: "progress 倒退", frame: i, t: round(cur.t, 3), uid: cur.uid, value: round(dp, 6), limit: 0 });
    }
    const expectedDp = ((cur.speed + prev.speed) / 2) * dt;
    const dpError = Math.abs(dp - expectedDp);
    const dpLimit = 0.08 + 0.1 * expectedDp;
    if (dpError > dpLimit) {
      progressMismatch.push({ frame: i, dp: round(dp, 4), expected: round(expectedDp, 4), error: round(dpError, 4), limit: round(dpLimit, 4), t: round(cur.t, 3), uid: cur.uid });
    }

    // 3. 高度突跳
    const absDy = Math.abs(dy);
    const heightLimit = 0.05 + 2.5 * dt;
    heightJumps.push({ absDy, limit: heightLimit });
    if (absDy > heightLimit) {
      addFailure(failures, {
        type: "高度突跳", frame: i, t: round(cur.t, 3), uid: cur.uid,
        value: { dy: round(dy, 4), yPrev: round(prev.y, 4), y: round(cur.y, 4), hereY: cur.hereY }, limit: round(heightLimit, 4),
      });
    }

    // 4. 车头与运动方向夹角
    const angle = horizontalAngleDeg(cur.forward, dx, dz);
    headingAngles.push(angle);
  }

  for (let i = 0; i < n; i++) {
    const f = frames[i];
    const distance = f.distances?.[laneIndex];
    if (Number.isFinite(distance)) {
      targetDistances.push(distance);
      if (!maxDistanceSample || distance > maxDistanceSample.distance) {
        maxDistanceSample = { frame: i, t: round(f.t, 3), uid: f.uid, distance: round(distance, 4), x: round(f.x, 4), z: round(f.z, 4) };
      }
    }
    if (Array.isArray(f.distances) && f.distances.length === 5) {
      const min = Math.min(...f.distances);
      if (Math.abs(distance - min) < 1e-6) nearestTargetCount++;
    }
    if (!f.hit) {
      missCount++;
      // 参照系：车该贴在【可见路面】上（visibleGroundY = Raycaster 对渲染网格的命中高度）。
      // hereY 是核心设计剖面，多层赛道与可见路面差可达 1.8m，不能当车高参照。
      const reference = Number.isFinite(f.visibleGroundY) ? f.visibleGroundY : f.hereY;
      const dev = Number.isFinite(reference) ? Math.abs(f.y - (reference + CAR_HEIGHT)) : Infinity;
      if (!(dev <= 0.15)) {
        missAnomalies.push({ frame: i, t: round(f.t, 3), uid: f.uid, dev: round(dev, 4), y: round(f.y, 4), hereY: f.hereY });
        addFailure(failures, { type: "射线 miss 伴随高度异常", frame: i, t: round(f.t, 3), uid: f.uid, value: { dev: round(dev, 4), y: round(f.y, 4), hereY: f.hereY }, limit: 0.15 });
      }
    }
    if (Number.isFinite(f.hereY) && Number.isFinite(f.rayOriginY)) {
      const originError = Math.abs(f.rayOriginY - f.hereY - 2);
      if (originError > 0.05) {
        rayOriginErrors.push({ frame: i, error: round(originError, 4), t: round(f.t, 3), uid: f.uid });
        addFailure(failures, { type: "射线原点异常", frame: i, t: round(f.t, 3), uid: f.uid, value: round(originError, 4), limit: 0.05 });
      }
    }
  }

  const maxDist = targetDistances.length ? Math.max(...targetDistances) : Infinity;
  const p99Dist = targetDistances.length ? percentile(targetDistances, 0.99) : Infinity;
  const nearestRatio = n ? nearestTargetCount / n : 0;
  if (maxDist > 0.2 || p99Dist > 0.1 || nearestRatio < 0.95) {
    addFailure(failures, {
      type: "车道偏离", value: { max: round(maxDist, 4), p99: round(p99Dist, 4), nearestRatio: round(nearestRatio, 4), maxSample: maxDistanceSample },
      limit: { max: 0.2, p99: 0.1, nearestRatio: 0.95 },
    });
  }
  if (laneMismatchCount > 0) {
    addFailure(failures, { type: "采样期间车道变化", value: laneMismatchCount, limit: 0 });
  }

  const validAngles = headingAngles.filter((a) => a !== null);
  const run45 = longestRun(frames, headingAngles.map((a) => a !== null && a > 45), { frames: 6, seconds: 0.2 });
  const run60 = longestRun(frames, headingAngles.map((a) => a !== null && a > 60), { frames: 3, seconds: 0.1 });
  if (run45.qualified || run60.qualified) {
    const run = run60.qualified ? run60 : run45;
    addFailure(failures, {
      type: "持续横置/反向", value: { maxRun45: run45, maxRun60: run60 },
      detail: { frame: run.endFrame, t: run.endT, uid: run.uid, angle: round(validAngles[run.endFrame], 2) ?? null },
    });
  }

  result.teleport = {
    maxHorizontal: round(Math.max(...teleports.map((v) => v.dxy)), 4),
    max3D: round(Math.max(...teleports.map((v) => v.d3)), 4),
    maxExcess: round(Math.max(...teleports.map((v) => v.dxy - v.limit)), 4),
    violations: teleports.filter((v) => v.dxy > v.limit).length,
  };
  result.progress = {
    backwards: progressBackwards.length,
    diagnosticMismatches: progressMismatch.length,
    maxDeltaError: round(Math.max(0, ...progressMismatch.map((v) => v.error)), 4),
    worstDiagnosticMismatch: progressMismatch[0] ?? null,
    minDelta: round(Math.min(...frames.slice(1).map((f, i) => f.progress - frames[i].progress)), 6),
  };
  result.height = {
    maxAbsDelta: round(Math.max(...heightJumps.map((v) => v.absDy)), 4),
    maxExcess: round(Math.max(...heightJumps.map((v) => v.absDy - v.limit)), 4),
    violations: heightJumps.filter((v) => v.absDy > v.limit).length,
  };
  result.heading = {
    samples: validAngles.length,
    max: round(Math.max(...validAngles), 2),
    p99: round(percentile(validAngles, 0.99), 2),
    run45, run60,
  };
  result.laneStats = {
    maxDistance: round(maxDist, 4),
    p99Distance: round(p99Dist, 4),
    meanDistance: round(targetDistances.reduce((s, v) => s + v, 0) / (targetDistances.length || 1), 4),
    nearestTargetRatio: round(nearestRatio, 4),
    maxDistanceSample,
    mismatchedFrames: laneMismatchCount,
  };
  result.ray = {
    misses: missCount,
    missRatio: round(missCount / n, 4),
    missAnomalies: missAnomalies.length,
    originErrors: rayOriginErrors.length,
    worstMiss: missAnomalies[0] ?? null,
  };
  result.failures = failures;
  result.pass = failures.length === 0;
  return result;
}

const task = await taskSpace(`sim3d independent e2e ${Date.now()}`);
const page = task.page("p1");
let fatal = null;
const results = [];
let snapshotConfirmed = false;

async function readStoreLane() {
  return page.evaluate(() => {
    const anchor = document.querySelector('button[title="第 1 车道"]');
    if (!anchor) return null;
    const key = Object.keys(anchor).find((name) => name.startsWith("__reactFiber$"));
    let fiber = key ? anchor[key] : null;
    while (fiber) {
      const name = typeof fiber.type === "string" ? fiber.type : fiber.type?.name;
      if (name === "Sim3dControls") {
        let hook = fiber.memoizedState;
        while (hook) {
          const value = hook.memoizedState;
          if (value && typeof value === "object" && "lane" in value && "playing" in value && "rate" in value) {
            return { lane: value.lane, playing: value.playing, rate: value.rate, time: value.time };
          }
          hook = hook.next;
        }
      }
      fiber = fiber.return;
    }
    return null;
  });
}

async function transportLabel() {
  return page.evaluate(() =>
    document.querySelector('button[aria-label="播放"], button[aria-label="暂停"]')?.getAttribute("aria-label") ?? null,
  );
}

async function ensurePaused() {
  const label = await transportLabel();
  if (label === "暂停") await page.click('button[aria-label="暂停"]', { label: "pause simulator" });
  else if (label !== "播放") throw new Error(`未知播放状态: ${label}`);
}

async function resetVehicle() {
  await page.click('button[aria-label="重置"]', { label: "reset vehicle" });
  await page.waitForFunction(() => {
    const d = window.__sim3dE2E;
    return Boolean(d) && d.t < 0.1 && d.progress < 0.1;
  }, undefined, { timeout: 15000 });
}

async function selectTrack(track) {
  await page.click(track.selector, { label: `select ${track.name}` });
  await page.waitForFunction(
    (selector) => document.querySelector(selector)?.getAttribute("aria-pressed") === "true",
    track.selector,
    { timeout: 15000 },
  );
  await page.waitForFunction(() => {
    const d = window.__sim3dE2E;
    return Boolean(d) && d.t < 0.1 && d.progress < 0.1;
  }, undefined, { timeout: 15000 });
}

async function selectLane(laneNumber) {
  const laneIndex = laneNumber - 1;
  const selector = `button[title="第 ${laneNumber} 车道"]`;
  await page.click(selector, { label: `select lane ${laneNumber}` });
  await page.waitForFunction(
    ({ selector: buttonSelector, index }) =>
      document.querySelector(buttonSelector)?.getAttribute("aria-pressed") === "true" &&
      window.__sim3dE2E?.lane === index &&
      Array.isArray(window.__sim3dE2E?.distances) &&
      window.__sim3dE2E.distances[index] <= 0.05,
    { selector, index: laneIndex },
    { timeout: 15000 },
  );
  const store = await readStoreLane();
  const telemetryLane = await page.evaluate(() => window.__sim3dE2E?.lane ?? null);
  if (telemetryLane !== laneIndex || (store && store.lane !== laneIndex)) {
    throw new Error(`车道点击未生效: expected=${laneIndex}, telemetry=${telemetryLane}, store=${JSON.stringify(store)}`);
  }
  return store;
}

async function startSampler() {
  await page.evaluate(() => {
    if (window.__independentSampler?.raf) cancelAnimationFrame(window.__independentSampler.raf);
    const sampler = { frames: [], raf: 0 };
    window.__independentSampler = sampler;
    const tick = (raf) => {
      const d = window.__sim3dE2E;
      if (d && Number.isFinite(d.t)) {
        sampler.frames.push({
          raf,
          i: sampler.frames.length,
          t: d.t, lane: d.lane, x: d.x, y: d.y, z: d.z,
          distances: Array.isArray(d.distances) ? d.distances.slice() : null,
          progress: d.progress, speed: d.speed, airborne: d.airborne, uid: d.uid, hit: d.hit,
          quaternion: Array.isArray(d.quaternion) ? d.quaternion.slice() : null,
          forward: Array.isArray(d.forward) ? d.forward.slice() : null,
          rayOriginY: d.rayOriginY, hereY: d.hereY, rawGroundY: d.rawGroundY, visibleGroundY: d.visibleGroundY,
          prevGroundY: d.prevGroundY,
        });
      }
      sampler.raf = requestAnimationFrame(tick);
    };
    sampler.raf = requestAnimationFrame(tick);
  });
}

async function stopSampler() {
  return page.evaluate(() => {
    const sampler = window.__independentSampler;
    if (!sampler) return [];
    cancelAnimationFrame(sampler.raf);
    delete window.__independentSampler;
    return sampler.frames;
  });
}

try {
  await page.goto(`${BASE_URL}?independent=${Date.now()}`, { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.reload({ waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForSelector('button[title="第 1 车道"]', { state: "visible", timeout: 30000 });
  await page.waitForFunction(() => Boolean(window.__sim3dE2E), undefined, { timeout: 30000 });

  const snapshot = await page.snapshot({ scope: "full_page" });
  const trackNamesInSnapshot = TRACKS.every((track) => snapshot.includes(`button "${track.name}"`));
  const laneNamesInSnapshot = LANES.every((lane) => snapshot.includes(`button "第 ${lane} 车道"`));
  const domTitles = await page.evaluate(() =>
    [...document.querySelectorAll("button[title]")].map((button) => button.getAttribute("title")),
  );
  const selectorsUnique = [...TRACKS.map((track) => track.name), ...LANES.map((lane) => `第 ${lane} 车道`)]
    .every((title) => domTitles.filter((item) => item === title).length === 1);
  snapshotConfirmed = trackNamesInSnapshot && laneNamesInSnapshot && selectorsUnique;
  if (!snapshotConfirmed) {
    throw new Error(`snapshot/DOM selector 确认失败: tracks=${trackNamesInSnapshot}, lanes=${laneNamesInSnapshot}, unique=${selectorsUnique}`);
  }

  await ensurePaused();
  await page.click('loc=role:button[name="1×"]', { label: "set 1x speed" });
  const rateState = await readStoreLane();
  if (rateState && rateState.rate !== 1) throw new Error(`倍速未设为 1x: ${JSON.stringify(rateState)}`);

  for (const track of TRACKS) {
    await ensurePaused();
    await selectTrack(track);
    for (const lane of LANES) {
      const record = { track: track.name, lane, selector: track.selector, pass: false };
      try {
        await ensurePaused();
        await resetVehicle();
        const store = await selectLane(lane);
        record.storeLaneAtClick = store?.lane ?? null;
        record.telemetryLaneAtClick = lane - 1;

        await page.click('button[aria-label="播放"]', { label: "play simulator" });
        await page.waitForFunction(() => (window.__sim3dE2E?.t ?? 0) > 0.01, undefined, { timeout: 10000 });
        await startSampler();
        await page.waitForFunction(
          (seconds) => {
            const frames = window.__independentSampler?.frames;
            return Boolean(frames && frames.length > 1 && frames[frames.length - 1].t - frames[0].t >= seconds);
          },
          RUN_SECONDS,
          { timeout: 30000 },
        );
        const frames = await stopSampler();
        await ensurePaused();
        Object.assign(record, analyze(frames, lane));
      } catch (error) {
        record.error = String(error?.message ?? error);
        record.failures = [{ type: "运行/点击验证异常", value: record.error }];
        try { await stopSampler(); await ensurePaused(); } catch { /* 保留原始错误 */ }
      }
      results.push(record);
      const summary = record.pass
        ? "PASS"
        : `FAIL ${record.failures?.slice(0, 2).map((f) => f.type).join(" / ") || record.error}`;
      console.log(
        `[${summary}] ${track.name} / 第${lane}车道 | ` +
        `帧=${record.frames ?? 0} 仿真=${record.simDuration ?? 0}s ` +
        `位移max=${record.teleport?.maxHorizontal ?? "-"} 后退=${record.progress?.backwards ?? "-"} ` +
        `高度max=${record.height?.maxAbsDelta ?? "-"} 横置run45=${record.heading?.run45?.seconds ?? "-"}s ` +
        `车道max=${record.laneStats?.maxDistance ?? "-"} 最近率=${record.laneStats?.nearestTargetRatio ?? "-"} ` +
        `miss=${record.ray?.misses ?? "-"}`,
      );
    }
  }

  const passCount = results.filter((r) => r.pass).length;
  const report = {
    generatedAt: new Date().toISOString(),
    baseUrl: BASE_URL,
    sampling: "page requestAnimationFrame -> window.__sim3dE2E",
    runSeconds: RUN_SECONDS,
    snapshotConfirmed,
    selectors: { tracks: TRACKS, lanes: LANES.map((lane) => `button[title="第 ${lane} 车道"]`) },
    summary: { total: results.length, passed: passCount, failed: results.length - passCount },
    results,
  };
  await fs.writeFile(REPORT_PATH, JSON.stringify(report, null, 2), "utf8");
  console.log(`\n总体结果: ${passCount}/${results.length} PASS, ${results.length - passCount} FAIL`);
  console.log(`完整报告: ${REPORT_PATH}`);
  if (passCount !== results.length) {
    for (const r of results.filter((item) => !item.pass)) {
      console.log(`\n失败详情 ${r.track} / 第${r.lane}车道:`);
      console.log(JSON.stringify(r.failures, null, 2));
    }
  }
} catch (error) {
  fatal = error;
  console.error("独立验证致命错误:", error);
} finally {
  if (!fatal) await task.finish({ keep: [] });
}
