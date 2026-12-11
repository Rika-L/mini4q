import fs from "node:fs/promises";

const OUT = "E:/mini4qu-sim3d/tools/e2e/user-pov";
const task = await taskSpace(271);
const page = task.page("p1");
const round = (v, d = 3) => Number.isFinite(v) ? Math.round(v * 10 ** d) / 10 ** d : v;

async function run(trackName, key, seconds) {
  await page.goto("http://localhost:3100/simulator?e2e=" + Date.now(), { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.reload({ waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForFunction(() => Boolean(window.__sim3dE2E), undefined, { timeout: 30000 });
  await page.waitForSelector(`button[title="${trackName}"]`, { state: "visible", timeout: 30000 });
  await page.click(`button[title="${trackName}"]`, { label: "select track " + trackName });
  await page.waitForFunction((selector) => document.querySelector(selector)?.getAttribute("aria-pressed") === "true", `button[title="${trackName}"]`, { timeout: 30000 });
  await page.waitForFunction(() => Boolean(window.__sim3dE2E) && window.__sim3dE2E.t < 0.1, undefined, { timeout: 30000 });
  await page.click('button[title="第 3 车道"]', { label: "select lane 3" });
  await page.click('loc=role:button[name="跟随"]', { label: "follow camera" });
  await page.click('button[aria-label="播放"]', { label: "play simulator" });
  await page.evaluate(() => {
    if (window.__povSampler?.raf) cancelAnimationFrame(window.__povSampler.raf);
    const s = { active: true, raf: 0, records: [] };
    window.__povSampler = s;
    const tick = () => {
      if (!s.active) return;
      const d = window.__sim3dE2E;
      if (d) s.records.push({ ms: performance.now(), t: d.t, uid: d.uid, progress: d.progress, speed: d.speed, x: d.x, y: d.y, z: d.z, hit: d.hit, hereY: d.hereY, rawGroundY: d.rawGroundY, distances: [...(d.distances ?? [])], forward: [...(d.forward ?? [])] });
      s.raf = requestAnimationFrame(tick);
    };
    s.raf = requestAnimationFrame(tick);
  });
  for (let i = 1; i <= Math.ceil(seconds / 5); i++) {
    await page.waitForTimeout(5000);
    const p = `${OUT}/explore-${key}-${i * 5}s.png`;
    await page.screenshot({ path: p });
  }
  const records = await page.evaluate(() => {
    const s = window.__povSampler;
    s.active = false; cancelAnimationFrame(s.raf); return s.records;
  });
  await fs.writeFile(`${OUT}/explore-${key}.json`, JSON.stringify(records, null, 2));
  const segments = [];
  for (const r of records) {
    const last = segments.at(-1);
    if (last && last.uid === r.uid) {
      last.end = r.progress; last.maxY = Math.max(last.maxY, r.y); last.minY = Math.min(last.minY, r.y); last.frames++;
    } else segments.push({ uid: r.uid, start: r.progress, end: r.progress, minY: r.y, maxY: r.y, frames: 1 });
  }
  console.log("TRACK", trackName, "frames", records.length, "progress", round(records[0]?.progress), round(records.at(-1)?.progress), "segments", segments.length);
  for (const s of segments) console.log("SEG", s.uid, round(s.start), round(s.end), "y", round(s.minY), round(s.maxY), "n", s.frames);
}

await run("峡谷杯 · 千折回响", "canyon", 20);
await run("幻影杯 · 螺旋迷宫", "phantom", 30);
console.log("SPACE_ID", task.spaceId);
