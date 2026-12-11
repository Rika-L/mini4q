import fs from "node:fs/promises";
const OUT = "E:/mini4qu-sim3d/tools/e2e/user-pov";
const task = await taskSpace(271);
const page = task.page("p1");
for (let lane = 1; lane <= 5; lane++) {
  await page.goto("http://localhost:3100/simulator?lane=" + lane + "-" + Date.now(), { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForFunction(() => Boolean(window.__sim3dE2E), undefined, { timeout: 30000 });
  await page.click('button[title="峡谷杯 · 千折回响"]', { label: "select canyon" });
  await page.waitForFunction(() => document.querySelector('button[title="峡谷杯 · 千折回响"]')?.getAttribute("aria-pressed") === "true", undefined, { timeout: 30000 });
  await page.waitForFunction(() => window.__sim3dE2E?.uid === "original-canyon-echo-0", undefined, { timeout: 30000 });
  await page.click(`button[title="第 ${lane} 车道"]`, { label: "select lane " + lane });
  await page.waitForFunction((l) => window.__sim3dE2E?.lane === l, lane - 1, { timeout: 30000 });
  await page.click('button[aria-label="播放"]', { label: "play" });
  await page.waitForFunction(() => (window.__sim3dE2E?.t ?? 0) > 0.05, undefined, { timeout: 10000 });
  await page.evaluate(() => {
    if (window.__povSampler?.raf) cancelAnimationFrame(window.__povSampler.raf);
    const s = { active: true, raf: 0, records: [] }; window.__povSampler = s;
    const tick = () => { if (!s.active) return; const d = window.__sim3dE2E; if (d) s.records.push({ ms: performance.now(), p: d.progress, y: d.y, hereY: d.hereY, uid: d.uid, hit: d.hit, lane: d.lane, x: d.x, z: d.z, dist: d.distances?.[d.lane] }); s.raf = requestAnimationFrame(tick); };
    s.raf = requestAnimationFrame(tick);
  });
  await page.waitForFunction(() => window.__sim3dE2E?.progress > 6, undefined, { timeout: 30000 });
  const records = await page.evaluate(() => { const s = window.__povSampler; s.active = false; cancelAnimationFrame(s.raf); return s.records; });
  await fs.writeFile(`${OUT}/canyon-lane${lane}.json`, JSON.stringify(records, null, 2));
  const changer = records.filter(r => r.uid === "original-canyon-echo-1");
  const at = (p) => changer.reduce((best, r) => Math.abs(r.p - p) < Math.abs(best.p - p) ? r : best, changer[0]);
  console.log("LANE", lane, "frames", records.length,
    "yMax", Math.max(...changer.map(r => r.y)).toFixed(3),
    "y@1.8", at(1.8).y.toFixed(3), "y@3.0", at(3.0).y.toFixed(3), "y@4.5", at(4.5).y.toFixed(3),
    "here@3.0", at(3.0).hereY.toFixed(3), "laneDistMax", Math.max(...records.map(r => r.dist ?? 0)).toFixed(3));
}
