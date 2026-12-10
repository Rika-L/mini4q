import fs from "node:fs/promises";

const SPACE_ID = 271;
const OUT = "E:/mini4qu-sim3d/tools/e2e/user-pov";
const task = await taskSpace(SPACE_ID);
const page = task.page("p1");
const round = (v, d = 3) => Number.isFinite(v) ? Math.round(v * 10 ** d) / 10 ** d : v;

await fs.mkdir(OUT, { recursive: true });
await page.goto("http://localhost:3100/simulator?e2e=" + Date.now(), { waitUntil: "domcontentloaded", timeout: 60000 });
await page.reload({ waitUntil: "domcontentloaded", timeout: 60000 });
await page.waitForSelector('button[title="第 1 车道"]', { state: "visible", timeout: 30000 });
await page.waitForFunction(() => Boolean(window.__sim3dE2E), undefined, { timeout: 30000 });
await page.click('button[title="第 1 车道"]', { label: "select lane 1" });
await page.click('loc=role:button[name="跟随"]', { label: "follow camera" });
await page.click('button[aria-label="播放"]', { label: "play simulator" });
await page.evaluate(() => {
  if (window.__povSampler?.raf) cancelAnimationFrame(window.__povSampler.raf);
  const s = { active: true, raf: 0, records: [] };
  window.__povSampler = s;
  const tick = () => {
    if (!s.active) return;
    const d = window.__sim3dE2E;
    if (d) s.records.push({
      ms: performance.now(), t: d.t, uid: d.uid, lane: d.lane, progress: d.progress,
      speed: d.speed, x: d.x, y: d.y, z: d.z, hit: d.hit, airborne: d.airborne,
      hereY: d.hereY, rawGroundY: d.rawGroundY, distances: [...(d.distances ?? [])],
      forward: [...(d.forward ?? [])], quaternion: [...(d.quaternion ?? [])],
    });
    s.raf = requestAnimationFrame(tick);
  };
  s.raf = requestAnimationFrame(tick);
});

const shots = [];
for (let i = 0; i < 6; i++) {
  await page.waitForTimeout(5000);
  const p = `${OUT}/explore-lane1-${(i + 1) * 5}s.png`;
  await page.screenshot({ path: p });
  shots.push(p);
  const state = await page.evaluate(() => {
    const d = window.__sim3dE2E;
    return { t: d?.t, progress: d?.progress, uid: d?.uid, y: d?.y, speed: d?.speed };
  });
  console.log("SHOT", p, JSON.stringify({ t: round(state.t), progress: round(state.progress), uid: state.uid, y: round(state.y), speed: round(state.speed) }));
}
const records = await page.evaluate(() => {
  const s = window.__povSampler;
  s.active = false;
  cancelAnimationFrame(s.raf);
  return s.records;
});
await fs.writeFile(`${OUT}/explore-lane1.json`, JSON.stringify(records, null, 2));
const segments = [];
for (const r of records) {
  const last = segments.at(-1);
  if (last && last.uid === r.uid) {
    last.end = r.progress; last.maxY = Math.max(last.maxY, r.y); last.minY = Math.min(last.minY, r.y);
    last.frames++;
  } else {
    segments.push({ uid: r.uid, start: r.progress, end: r.progress, minY: r.y, maxY: r.y, frames: 1 });
  }
}
console.log("FRAMES", records.length, "PROGRESS", round(records[0]?.progress), round(records.at(-1)?.progress), "SEGMENTS", segments.length);
for (const s of segments) console.log("SEG", s.uid, "p", round(s.start), "..", round(s.end), "y", round(s.minY), "..", round(s.maxY), "frames", s.frames);
console.log("SPACE_ID", task.spaceId);
