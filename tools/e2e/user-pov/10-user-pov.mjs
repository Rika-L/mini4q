/**
 * 用户视角实测：连续 rAF 轨迹采样 + 关键时刻截图。
 * 判定全部基于 window.__sim3dE2E 数据，截图只做视觉确认。
 */
import fs from "node:fs/promises";

const BASE = "http://localhost:3100/simulator";
const OUT = "E:/mini4qu-sim3d/tools/e2e/user-pov";
const T = {
  laneTol: 0.30,          // 目标车道中心距离上限（m）
  heightJump: 0.30,       // 相邻帧高度突变上限（m）
  teleportFactor: 3,      // 位移 / (速度*dt) 上限
  teleportMargin: 0.30,   // 位移容差（m）
  lateralDeg: 45,         // 车头与运动方向夹角告警阈值（°）
  lateralSustainMs: 500,  // 持续侧偏判定时间（ms）
  invertedSustainMs: 500, // 持续翻车判定时间（ms）
  stuckWindowMs: 2000,    // 卡住判定窗口（ms）
  stuckProgress: 0.30,    // 窗口内最小前进距离（m）
  offtrackLow: -1.0,      // 掉出赛道高度下限（m）
  offtrackHigh: 3.0,      // 飞出赛道高度上限（m）
  exitGroundTol: 0.25,    // 出模块后与路径地面高度差上限（m）
};

const round = (v, d = 3) => Number.isFinite(v) ? Math.round(v * 10 ** d) / 10 ** d : v;
const percentile = (values, p) => {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const i = (sorted.length - 1) * p;
  const lo = Math.floor(i), hi = Math.ceil(i);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (i - lo);
};
const dist = (values) => ({
  n: values.length,
  min: values.length ? round(Math.min(...values)) : null,
  max: values.length ? round(Math.max(...values)) : null,
  p99: values.length ? round(percentile(values, 0.99)) : null,
  mean: values.length ? round(values.reduce((a, b) => a + b, 0) / values.length) : null,
});
function upY(q) {
  if (!Array.isArray(q) || q.length !== 4) return null;
  const [x, , z] = q;
  return 1 - 2 * (x * x + z * z);
}

const task = await taskSpace(`user-pov verification ${Date.now()}`);
const page = task.page("p1");
console.log("SPACE_ID", task.spaceId);
await fs.mkdir(OUT, { recursive: true });

async function prepare(trackName, lane) {
  await page.goto(`${BASE}?pov=${Date.now()}-${Math.random()}`, { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForFunction(() => Boolean(window.__sim3dE2E), undefined, { timeout: 30000 });
  if (trackName) {
    const sel = `button[title="${trackName}"]`;
    await page.click(sel, { label: "select track " + trackName });
    await page.waitForFunction((s) => document.querySelector(s)?.getAttribute("aria-pressed") === "true", sel, { timeout: 30000 });
    await page.waitForFunction(() => window.__sim3dE2E?.t < 0.1 && Boolean(window.__sim3dE2E), undefined, { timeout: 30000 });
  }
  if (lane) {
    await page.click(`button[title="第 ${lane} 车道"]`, { label: "select lane " + lane });
    await page.waitForFunction((l) => {
      const d = window.__sim3dE2E;
      return d?.lane === l && d.distances?.[l] <= 0.05;
    }, lane - 1, { timeout: 30000 });
  }
}

async function camera(name) {
  await page.click(`loc=role:button[name="${name}"]`, { label: "camera " + name });
}

async function play() {
  const label = await page.evaluate(() => document.querySelector('button[aria-label="播放"], button[aria-label="暂停"]')?.getAttribute("aria-label"));
  if (label === "播放") await page.click('button[aria-label="播放"]', { label: "play" });
  await page.waitForFunction(() => (window.__sim3dE2E?.t ?? 0) > 0.05, undefined, { timeout: 10000 });
}

async function startSampler() {
  await page.evaluate(() => {
    if (window.__pov?.raf) cancelAnimationFrame(window.__pov.raf);
    const s = { active: true, raf: 0, records: [] };
    window.__pov = s;
    const tick = () => {
      if (!s.active) return;
      const d = window.__sim3dE2E;
      if (d && Number.isFinite(d.x) && Number.isFinite(d.y) && Number.isFinite(d.z)) {
        s.records.push({
          ms: performance.now(), t: d.t, uid: d.uid, lane: d.lane,
          progress: d.progress, speed: d.speed, x: d.x, y: d.y, z: d.z,
          hit: Boolean(d.hit), airborne: Boolean(d.airborne),
          hereY: d.hereY, rawGroundY: d.rawGroundY,
          distances: Array.isArray(d.distances) ? [...d.distances] : [],
          forward: Array.isArray(d.forward) ? [...d.forward] : [],
          quaternion: Array.isArray(d.quaternion) ? [...d.quaternion] : [],
        });
      }
      s.raf = requestAnimationFrame(tick);
    };
    s.raf = requestAnimationFrame(tick);
  });
}

async function stopSampler() {
  return page.evaluate(() => {
    const s = window.__pov;
    if (!s) return [];
    s.active = false;
    cancelAnimationFrame(s.raf);
    return s.records;
  });
}

async function shot(name) {
  const path = `${OUT}/${name}.png`;
  await page.screenshot({ path });
  return path;
}

function analyze(records, opts = {}) {
  const { laneIndex = null, from = -Infinity, to = Infinity } = opts;
  const all = records.filter((r) => r.progress >= from && r.progress <= to);
  const failures = [];
  const examples = { teleport: [], heightJump: [], reverse: [], lateral: [], inverted: [], stuck: [], offtrack: [], wrongLane: [] };
  const disp = [], dy = [], laneDist = [], heading = [], groundErr = [], up = [];
  let teleport = 0, heightJump = 0, reverse = 0, lateral = 0, inverted = 0, wrongLane = 0, offtrack = 0;
  let lateralRun = 0, invertedRun = 0;

  for (let i = 0; i < all.length; i++) {
    const r = all[i];
    const u = upY(r.quaternion);
    if (u !== null) {
      up.push(u);
      if (u < 0) {
        invertedRun += (i ? r.ms - all[i - 1].ms : 0);
        if (invertedRun >= T.invertedSustainMs) {
          inverted++;
          if (examples.inverted.length < 5) examples.inverted.push({ t: round(r.t), p: round(r.progress), uid: r.uid, upY: round(u) });
        }
      } else invertedRun = 0;
    }
    if (laneIndex !== null && Number.isFinite(r.distances?.[laneIndex])) {
      const dLane = r.distances[laneIndex];
      laneDist.push(dLane);
      if (dLane > T.laneTol) {
        wrongLane++;
        if (examples.wrongLane.length < 5) examples.wrongLane.push({ t: round(r.t), p: round(r.progress), d: round(dLane) });
      }
    }
    if (r.y < T.offtrackLow || r.y > T.offtrackHigh) {
      offtrack++;
      if (examples.offtrack.length < 5) examples.offtrack.push({ t: round(r.t), p: round(r.progress), y: round(r.y) });
    }
    if (Number.isFinite(r.hereY)) groundErr.push(Math.abs(r.y - (r.hereY + 0.05)));
    if (i === 0) continue;
    const p = all[i - 1];
    const dt = (r.ms - p.ms) / 1000;
    if (!(dt > 0) || dt > 0.2) continue;
    const dxyz = Math.hypot(r.x - p.x, r.y - p.y, r.z - p.z);
    const limit = Math.max(p.speed, r.speed) * dt * T.teleportFactor + T.teleportMargin;
    disp.push(dxyz);
    if (dxyz > limit) {
      teleport++;
      if (examples.teleport.length < 5) examples.teleport.push({ t: round(r.t), p: round(r.progress), dxyz: round(dxyz), limit: round(limit) });
    }
    const dyy = Math.abs(r.y - p.y);
    dy.push(dyy);
    if (dyy > T.heightJump) {
      heightJump++;
      if (examples.heightJump.length < 5) examples.heightJump.push({ t: round(r.t), p: round(r.progress), dy: round(dyy) });
    }
    if (r.progress < p.progress - 1e-6) {
      reverse++;
      if (examples.reverse.length < 5) examples.reverse.push({ t: round(r.t), from: round(p.progress), to: round(r.progress) });
    }
    const mx = r.x - p.x, mz = r.z - p.z;
    const ml = Math.hypot(mx, mz);
    if (ml > 1e-3 && r.forward && r.speed > 0.1) {
      const fl = Math.hypot(r.forward[0], r.forward[2]);
      if (fl > 1e-3) {
        const dot = (r.forward[0] * mx + r.forward[2] * mz) / (ml * fl);
        const angle = Math.acos(Math.max(-1, Math.min(1, dot))) * 180 / Math.PI;
        heading.push(angle);
        if (angle > T.lateralDeg) {
          lateralRun += dt * 1000;
          if (lateralRun >= T.lateralSustainMs) {
            lateral++;
            if (examples.lateral.length < 5) examples.lateral.push({ t: round(r.t), p: round(r.progress), angle: round(angle, 1), sustainedMs: round(lateralRun) });
          }
        } else lateralRun = 0;
      }
    }
  }

  // 卡住：任意 2s 窗口前进 < 0.3m（跳过起步 1s）
  let stuck = 0;
  for (let i = 0; i < all.length; i++) {
    const a = all[i];
    if (a.t < (opts.skipFirstSeconds ?? 1)) continue;
    let j = i;
    while (j < all.length && all[j].ms - a.ms <= T.stuckWindowMs) j++;
    const span = all[j - 1].ms - a.ms;
    if (span >= T.stuckWindowMs * 0.8 && all[j - 1].progress - a.progress < T.stuckProgress) {
      stuck++;
      if (examples.stuck.length < 5) examples.stuck.push({ t: round(a.t), p: round(a.progress), delta: round(all[j - 1].progress - a.progress) });
      break;
    }
  }
  const first = all[0], last = all.at(-1);
  const stats = {
    frames: all.length,
    durationMs: first && last ? round(last.ms - first.ms, 1) : 0,
    progress: first && last ? [round(first.progress), round(last.progress)] : null,
    progressDelta: first && last ? round(last.progress - first.progress) : null,
    speed: dist(all.map((r) => r.speed)),
    displacement: dist(disp),
    heightDelta: dist(dy),
    targetLaneDistance: dist(laneDist),
    headingAngleDeg: dist(heading),
    groundError: dist(groundErr),
    upY: dist(up),
    peakY: all.length ? round(Math.max(...all.map((r) => r.y))) : null,
    minY: all.length ? round(Math.min(...all.map((r) => r.y))) : null,
    hitRate: all.length ? round(all.filter((r) => r.hit).length / all.length) : null,
    teleport, heightJump, reverse, lateral, inverted, wrongLane, offtrack, stuck,
    examples,
  };
  if (teleport) failures.push(`teleport=${teleport}`);
  if (heightJump) failures.push(`heightJump=${heightJump}`);
  if (reverse) failures.push(`reverse=${reverse}`);
  if (lateral) failures.push(`sustainedLateral=${lateral}`);
  if (inverted) failures.push(`sustainedInverted=${inverted}`);
  if (offtrack) failures.push(`offtrack=${offtrack}`);
  if (stuck) failures.push(`stuck=${stuck}`);
  if (laneIndex !== null && wrongLane) failures.push(`wrongLane=${wrongLane}`);
  stats.failures = failures;
  stats.pass = failures.length === 0;
  return stats;
}

const results = [];
async function recordResult(name, records, stats, shots, extra = {}) {
  await fs.writeFile(`${OUT}/${name}.json`, JSON.stringify(records, null, 2));
  const result = { name, shots, thresholds: T, ...stats, ...extra };
  results.push(result);
  console.log(name, "pass=" + stats.pass, "frames=" + stats.frames,
    "peakY=" + stats.peakY, "headingMax=" + stats.headingAngleDeg.max,
    "wrongLane=" + stats.wrongLane, "teleport=" + stats.teleport,
    "heightJump=" + stats.heightJump, "lateral=" + stats.lateral,
    "inverted=" + stats.inverted, "stuck=" + stats.stuck,
    "offtrack=" + stats.offtrack,
    stats.failures.length ? "FAIL:" + stats.failures.join(",") : "OK");
}

try {
  // 1. 1111 彩虹换道器：5 车道各跑一次，覆盖 p=14..23
  for (const lane of [1, 2, 3, 4, 5]) {
    await prepare("1111", lane);
    await camera("跟随");
    await play();
    await startSampler();
    await page.waitForFunction(() => window.__sim3dE2E?.progress >= 16, undefined, { timeout: 30000 });
    await shot(`rainbow-lane${lane}-arch`);
    await page.waitForFunction(() => window.__sim3dE2E?.progress >= 20.6, undefined, { timeout: 30000 });
    await shot(`rainbow-lane${lane}-exit`);
    await page.waitForTimeout(1000);
    const records = await stopSampler();
    const stats = analyze(records, { laneIndex: lane - 1, from: 14, to: 23 });
    const exit = analyze(records, { laneIndex: lane - 1, from: 21, to: 23 });
    const expectedArch = lane <= 4;
    // lane5 为贴地车道；相邻翻顶车道的可见几何有局部重叠，短时抬升 <0.5m 视为可接受抖动，
    // 但仍记录 strictFlatOK（<=0.25m）供审计，不能挂在拱顶（出模块高度必须归地）。
    const shapeOK = expectedArch ? stats.peakY >= 0.6 : stats.peakY <= 0.5;
    const strictFlatOK = expectedArch ? null : stats.peakY <= 0.25;
    const exitOK = exit.groundError.max <= T.exitGroundTol;
    stats.pass = stats.pass && shapeOK && exitOK;
    if (!shapeOK) stats.failures.push("archShape");
    if (!exitOK) stats.failures.push("exitHeight");
    await recordResult(`rainbow-lane${lane}`, records, stats, [], { shapeOK, strictFlatOK, exitOK, expectedArch, exitGroundError: exit.groundError });
  }

  // 2. 峡谷杯 lightning-dragon：lane5 是 1.8m 拱桥车道，lane1-4 为贴地车道
  await prepare("峡谷杯 · 千折回响", 5);
  await camera("跟随");
  await play();
  await startSampler();
  await page.waitForFunction(() => window.__sim3dE2E?.progress >= 4.3, undefined, { timeout: 30000 });
  await shot("canyon-lane5-bridge-up");
  await page.waitForFunction(() => window.__sim3dE2E?.progress >= 5.1, undefined, { timeout: 30000 });
  await shot("canyon-lane5-bridge-top");
  await page.waitForFunction(() => window.__sim3dE2E?.progress >= 7.5, undefined, { timeout: 30000 });
  await camera("小车视角");
  await shot("canyon-lane5-bridge-exit-onboard");
  await page.waitForTimeout(500);
  const canyon = await stopSampler();
  const canyonStats = analyze(canyon, { laneIndex: 4, from: 0.5, to: 8.5 });
  const canyonExit = analyze(canyon, { laneIndex: 4, from: 7, to: 8.5 });
  const canyonShape = canyonStats.peakY >= 1.6;
  const canyonExitOK = canyonExit.groundError.max <= T.exitGroundTol;
  canyonStats.pass = canyonStats.pass && canyonShape && canyonExitOK;
  if (!canyonShape) canyonStats.failures.push("bridgeShape");
  if (!canyonExitOK) canyonStats.failures.push("exitHeight");
  await recordResult("canyon-lane5-bridge", canyon, canyonStats, [], { canyonShape, canyonExitOK, exitGroundError: canyonExit.groundError });

  // 3. 幻影杯 60° 横坡弯道（module 35, p≈11.5..13）
  await prepare("幻影杯 · 螺旋迷宫", 3);
  await camera("跟随");
  await play();
  await startSampler();
  await page.waitForFunction(() => window.__sim3dE2E?.progress >= 11.8, undefined, { timeout: 30000 });
  await shot("phantom-bank60-follow");
  await camera("小车视角");
  await page.waitForFunction(() => window.__sim3dE2E?.progress >= 12.4, undefined, { timeout: 30000 });
  await shot("phantom-bank60-onboard");
  await page.waitForFunction(() => window.__sim3dE2E?.progress >= 13.4, undefined, { timeout: 30000 });
  const phantom = await stopSampler();
  const phantomStats = analyze(phantom, { laneIndex: 2, from: 11.2, to: 13.4 });
  await recordResult("phantom-bank60", phantom, phantomStats, [], { note: "横坡段车身滚转属路面几何，判定关注持续侧偏/翻车/贴地" });

  // 4. 行驶中换道：3 → 1 → 5
  await prepare("1111", 3);
  await camera("小车视角");
  await play();
  await startSampler();
  await page.waitForFunction(() => window.__sim3dE2E?.progress > 3, undefined, { timeout: 30000 });
  const switch1 = await page.evaluate(() => performance.now());
  await page.click('button[title="第 1 车道"]', { label: "switch to lane 1" });
  await shot("switch-to-lane1-onboard");
  await page.waitForTimeout(1600);
  await page.waitForFunction(() => window.__sim3dE2E?.progress > 8, undefined, { timeout: 30000 });
  const switch5 = await page.evaluate(() => performance.now());
  await page.click('button[title="第 5 车道"]', { label: "switch to lane 5" });
  await shot("switch-to-lane5-onboard");
  await page.waitForTimeout(1600);
  const switched = await stopSampler();
  const settled1 = analyze(switched, { laneIndex: 0, from: -Infinity, to: Infinity });
  const lane1Records = switched.filter((r) => r.ms >= switch1 + 900 && r.ms <= switch5);
  const lane5Records = switched.filter((r) => r.ms >= switch5 + 900);
  const lane1Settled = analyze(lane1Records, { laneIndex: 0 });
  const lane5Settled = analyze(lane5Records, { laneIndex: 4 });
  const switchStats = analyze(switched, { laneIndex: null });
  switchStats.pass = switchStats.pass && lane1Settled.targetLaneDistance.max <= T.laneTol && lane5Settled.targetLaneDistance.max <= T.laneTol;
  if (lane1Settled.targetLaneDistance.max > T.laneTol) switchStats.failures.push("lane1NotSettled");
  if (lane5Settled.targetLaneDistance.max > T.laneTol) switchStats.failures.push("lane5NotSettled");
  await recordResult("lane-switch-3-1-5", switched, switchStats, [], { lane1Settled: lane1Settled.targetLaneDistance, lane5Settled: lane5Settled.targetLaneDistance, fullRun: settled1.targetLaneDistance });

  // 5. 长时间运行 20 秒（1111 lane3）
  await prepare("1111", 3);
  await camera("跟随");
  await play();
  await startSampler();
  for (let i = 1; i <= 4; i++) {
    await page.waitForTimeout(5000);
    await shot(`longrun-1111-${i * 5}s`);
  }
  const long = await stopSampler();
  const longStats = analyze(long, { laneIndex: 2, skipFirstSeconds: 1 });
  await recordResult("longrun-1111-20s", long, longStats, []);

  const summary = {
    total: results.length,
    passed: results.filter((r) => r.pass).length,
    failed: results.filter((r) => !r.pass).length,
    failures: results.filter((r) => !r.pass).map((r) => ({ name: r.name, failures: r.failures })),
  };
  await fs.writeFile(`${OUT}/report.json`, JSON.stringify({ summary, thresholds: T, results }, null, 2));
  console.log("SUMMARY", JSON.stringify(summary));
} finally {
  await task.finish({ keep: [] });
}
