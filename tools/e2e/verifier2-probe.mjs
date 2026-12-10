/** 仅诊断：当前构建下 miss 异常的 y / hereY / rawGroundY 语义，不改变严格判据。 */
const task = await taskSpace(`verifier2 probe ${Date.now()}`);
const page = task.page("p1");
const BASE_URL = "http://localhost:3100/simulator";
const round = (v, d = 4) => Number.isFinite(v) ? Math.round(v * 10 ** d) / 10 ** d : v;
const out = { generatedAt: new Date().toISOString(), cases: {} };
try {
  await page.goto(`${BASE_URL}?probe=${Date.now()}`, { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.reload({ waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForSelector('button[title="第 1 车道"]', { state: "visible", timeout: 30000 });
  await page.waitForFunction(() => Boolean(window.__sim3dE2E), undefined, { timeout: 30000 });
  let label = await page.evaluate(() => document.querySelector('button[aria-label="播放"],button[aria-label="暂停"]')?.getAttribute("aria-label"));
  if (label === "暂停") await page.click('button[aria-label="暂停"]');
  await page.click('loc=role:button[name="1×"]');

  for (const c of [
    { key: "canyonL1", track: 'button[title="峡谷杯 · 千折回响"]', lane: 1 },
    { key: "phantomL5", track: 'button[title="幻影杯 · 螺旋迷宫"]', lane: 5 },
  ]) {
    label = await page.evaluate(() => document.querySelector('button[aria-label="播放"],button[aria-label="暂停"]')?.getAttribute("aria-label"));
    if (label === "暂停") await page.click('button[aria-label="暂停"]');
    await page.click(c.track);
    await page.waitForFunction(() => (window.__sim3dE2E?.t ?? 0) < 0.1, undefined, { timeout: 15000 });
    await page.click('button[aria-label="重置"]');
    await page.click(`button[title="第 ${c.lane} 车道"]`);
    await page.waitForFunction(({ lane }) => window.__sim3dE2E?.lane === lane - 1, { lane: c.lane }, { timeout: 15000 });
    await page.click('button[aria-label="播放"]');
    await page.waitForFunction(() => (window.__sim3dE2E?.t ?? 0) > 0.01, undefined, { timeout: 10000 });
    await page.evaluate(() => {
      const s = { frames: [], raf: 0 };
      window.__v2probe = s;
      const tick = (raf) => {
        const d = window.__sim3dE2E;
        if (d && Number.isFinite(d.t)) s.frames.push({ t: d.t, uid: d.uid, hit: d.hit, y: d.y, hereY: d.hereY, rawGroundY: d.rawGroundY, prevGroundY: d.prevGroundY, originY: d.rayOriginY });
        s.raf = requestAnimationFrame(tick);
      };
      s.raf = requestAnimationFrame(tick);
    });
    await page.waitForFunction(() => window.__v2probe?.frames.at(-1)?.t >= 4.2, undefined, { timeout: 30000 });
    const frames = await page.evaluate(() => { cancelAnimationFrame(window.__v2probe.raf); const f = window.__v2probe.frames; delete window.__v2probe; return f; });
    label = await page.evaluate(() => document.querySelector('button[aria-label="播放"],button[aria-label="暂停"]')?.getAttribute("aria-label"));
    if (label === "暂停") await page.click('button[aria-label="暂停"]');
    const bad = frames.map((f, i) => ({ ...f, i, dev: Math.abs(f.y - (f.hereY + 0.05)), profileGap: Math.abs((f.rawGroundY ?? NaN) - (f.hereY ?? NaN)) }))
      .filter((f) => !f.hit && Number.isFinite(f.hereY) && f.dev > 0.15);
    bad.sort((a, b) => b.dev - a.dev);
    out.cases[c.key] = {
      frames: frames.length,
      misses: frames.filter((f) => !f.hit).length,
      anomalies: bad.length,
      originYEmitted: frames.some((f) => Number.isFinite(f.originY)),
      worst: bad.slice(0, 3).map((f) => ({ frame: f.i, t: round(f.t, 3), uid: f.uid, y: round(f.y), hereY: round(f.hereY, 4), rawGroundY: round(f.rawGroundY, 4), dev: round(f.dev, 4), profileGap: round(f.profileGap, 4) })),
    };
  }
  console.log(JSON.stringify(out, null, 2));
} catch (e) {
  out.error = String(e?.message ?? e);
  console.error(out.error);
} finally {
  await task.finish({ keep: [] });
}
