/** 最终独立复核：针对上次失败的具体案例逐帧回查（严格判据，不放宽）。 */
const fs = await import("node:fs/promises");
const BASE_URL = "http://localhost:3100/simulator";
const CAR_HEIGHT = 0.05;
const round = (v, d = 4) => Number.isFinite(v) ? Math.round(v * 10 ** d) / 10 ** d : v;
const pct = (values, p) => {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b);
  const i = (s.length - 1) * p;
  const lo = Math.floor(i), hi = Math.ceil(i);
  return s[lo] + (s[hi] - s[lo]) * (i - lo);
};
function angleDeg(f, dx, dz) {
  const fl = Math.hypot(f.forward?.[0] ?? 0, f.forward?.[2] ?? 0);
  const m = Math.hypot(dx, dz);
  if (fl < 1e-8 || m < 1e-8) return null;
  return Math.acos(Math.max(-1, Math.min(1, (f.forward[0] * dx + f.forward[2] * dz) / (fl * m)))) * 180 / Math.PI;
}
function nearestIndex(frames, t) {
  let best = 0;
  for (let i = 1; i < frames.length; i++) if (Math.abs(frames[i].t - t) < Math.abs(frames[best].t - t)) best = i;
  return best;
}
function analyze(frames, lane, focusT) {
  const laneIndex = lane - 1;
  const heightViolations = [], missAnomalies = [], angles = [];
  for (let i = 1; i < frames.length; i++) {
    const p = frames[i - 1], c = frames[i], dt = c.t - p.t;
    if (dt <= 0) continue;
    const dy = c.y - p.y, limit = 0.05 + 2.5 * dt;
    if (Math.abs(dy) > limit) heightViolations.push({ frame: i, t: round(c.t, 3), uid: c.uid, dy: round(dy), limit: round(limit) });
    const a = angleDeg(c, c.x - p.x, c.z - p.z);
    angles.push({ frame: i, t: round(c.t, 3), uid: c.uid, angle: round(a, 2), dt });
  }
  for (let i = 0; i < frames.length; i++) {
    const f = frames[i];
    if (!f.hit && Number.isFinite(f.hereY)) {
      const dev = Math.abs(f.y - (f.hereY + CAR_HEIGHT));
      if (dev > 0.15) missAnomalies.push({
        frame: i, t: round(f.t, 3), uid: f.uid, dev: round(dev), y: round(f.y), hereY: round(f.hereY, 4),
        rawGroundY: round(f.rawGroundY, 4), prevGroundY: round(f.prevGroundY, 4), airborne: f.airborne,
      });
    }
  }
  const focusIdx = nearestIndex(frames, focusT);
  const focus = frames[focusIdx];
  const prev = frames[focusIdx - 1];
  const distances = frames.map((f) => f.distances?.[laneIndex]).filter(Number.isFinite);
  return {
    frames: frames.length, simDuration: round(frames.at(-1).t - frames[0].t, 3),
    focus: {
      frame: focusIdx, t: round(focus.t, 3), uid: focus.uid, hit: focus.hit, y: round(focus.y), hereY: round(focus.hereY, 4),
      dy: prev ? round(focus.y - prev.y) : null,
      dyLimit: prev ? round(0.05 + 2.5 * (focus.t - prev.t)) : null,
      dev: Number.isFinite(focus.hereY) ? round(Math.abs(focus.y - (focus.hereY + CAR_HEIGHT))) : null,
      laneDistance: round(focus.distances?.[laneIndex]),
    },
    heightViolations, missAnomalies: { count: missAnomalies.length, worst: missAnomalies.slice().sort((a, b) => b.dev - a.dev).slice(0, 5) },
    lane: { max: round(Math.max(...distances)), p99: round(pct(distances, 0.99)) },
    heading: {
      max: round(Math.max(...angles.map((a) => a.angle)), 2),
      top: angles.slice().sort((a, b) => b.angle - a.angle).slice(0, 5).map(({ frame, t, uid, angle }) => ({ frame, t, uid, angle })),
      spiral35Max: round(Math.max(0, ...angles.filter((a) => a.uid === "original-spiral-labyrinth-35").map((a) => a.angle)), 2),
    },
  };
}

const task = await taskSpace(`final targeted recheck ${Date.now()}`);
const page = task.page("p1");
const out = { generatedAt: new Date().toISOString(), cases: {} };
try {
  await page.goto(`${BASE_URL}?targeted=${Date.now()}`, { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.reload({ waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForSelector('button[title="第 1 车道"]', { state: "visible", timeout: 30000 });
  await page.waitForFunction(() => Boolean(window.__sim3dE2E), undefined, { timeout: 30000 });
  const label = await page.evaluate(() => document.querySelector('button[aria-label="播放"],button[aria-label="暂停"]')?.getAttribute("aria-label"));
  if (label === "暂停") await page.click('button[aria-label="暂停"]');
  await page.click('loc=role:button[name="1×"]');

  for (const c of [
    { key: "starL1", track: 'button[title="星轨杯 · 霓虹回廊"]', lane: 1, focusT: 3.491 },
    { key: "starL2", track: 'button[title="星轨杯 · 霓虹回廊"]', lane: 2, focusT: 1.291 },
    { key: "phantomL1", track: 'button[title="幻影杯 · 螺旋迷宫"]', lane: 1, focusT: 3.464 },
  ]) {
    const playLabel = await page.evaluate(() => document.querySelector('button[aria-label="播放"],button[aria-label="暂停"]')?.getAttribute("aria-label"));
    if (playLabel === "暂停") await page.click('button[aria-label="暂停"]');
    await page.click(c.track);
    await page.waitForFunction(() => (window.__sim3dE2E?.t ?? 0) < 0.1, undefined, { timeout: 15000 });
    await page.click('button[aria-label="重置"]');
    await page.waitForFunction(() => (window.__sim3dE2E?.t ?? 0) < 0.1, undefined, { timeout: 15000 });
    await page.click(`button[title="第 ${c.lane} 车道"]`);
    await page.waitForFunction(({ lane }) => window.__sim3dE2E?.lane === lane - 1, { lane: c.lane }, { timeout: 15000 });
    await page.click('button[aria-label="播放"]');
    await page.waitForFunction(() => (window.__sim3dE2E?.t ?? 0) > 0.01, undefined, { timeout: 10000 });
    await page.evaluate(() => {
      const s = { frames: [], raf: 0 };
      window.__probe = s;
      const tick = (raf) => {
        const d = window.__sim3dE2E;
        if (d && Number.isFinite(d.t)) s.frames.push({
          raf, t: d.t, lane: d.lane, x: d.x, y: d.y, z: d.z, uid: d.uid, hit: d.hit,
          hereY: d.hereY, rawGroundY: d.rawGroundY, prevGroundY: d.prevGroundY, airborne: d.airborne,
          distances: Array.isArray(d.distances) ? d.distances.slice() : null,
          forward: Array.isArray(d.forward) ? d.forward.slice() : null,
        });
        s.raf = requestAnimationFrame(tick);
      };
      s.raf = requestAnimationFrame(tick);
    });
    await page.waitForFunction(() => window.__probe?.frames.at(-1)?.t >= 4.2, undefined, { timeout: 30000 });
    const frames = await page.evaluate(() => { cancelAnimationFrame(window.__probe.raf); const f = window.__probe.frames; delete window.__probe; return f; });
    const pausedLabel = await page.evaluate(() => document.querySelector('button[aria-label="播放"],button[aria-label="暂停"]')?.getAttribute("aria-label"));
    if (pausedLabel === "暂停") await page.click('button[aria-label="暂停"]');
    out.cases[c.key] = analyze(frames, c.lane, c.focusT);
  }
  console.log(JSON.stringify(out, null, 2));
} catch (e) {
  out.error = String(e?.message ?? e);
  console.error(out.error);
} finally {
  await fs.writeFile("E:/mini4qu-sim3d/tools/e2e/targeted-recheck.json", JSON.stringify(out, null, 2), "utf8");
  await task.finish({ keep: [] });
}
