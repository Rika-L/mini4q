/**
 * 真机 3D 模拟器截图：把车开上飞鼠换道器，在爬坡/腾空/落地三个瞬间截屏。
 * 复用 simulator-lightning-changer.cjs 的赛道注入方式，读取 __sim3dE2E 遥测。
 */
const path = require("node:path");
const { chromium } = require("@playwright/test");

const BASE_URL = process.env.SIM_E2E_BASE_URL ?? "http://127.0.0.1:3101";
const CHROME = process.env.CHROME_PATH ?? "C:/Program Files/Google/Chrome/Application/chrome.exe";
const OUT_DIR = path.resolve("docs/research/images/musasabi");
const CHANGER_UID = "musa";
const RUN_MS = Number(process.env.SIM_MUSA_RUN_MS ?? 30000);
const FLIP = process.env.SIM_MUSA_FLIP === "1";
const suffix = FLIP ? "-flip" : "";

const track = {
  version: 1,
  id: `e2e-musasabi-flight-${FLIP ? "flip-" : ""}${Date.now()}`,
  name: FLIP ? "飞鼠换道器真机飞行验证（镜像）" : "飞鼠换道器真机飞行验证",
  rails: 5,
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
  pieces: [
    { uid: "start", defId: "start", turn: 0, flip: false, autoTurn: false, free: { x: 0, y: 0, heading: 0 } },
    { uid: "s0", defId: "straight-full", turn: 0, flip: false, autoTurn: false },
    { uid: "s1", defId: "straight-full", turn: 0, flip: false, autoTurn: false },
    { uid: "musa", defId: "musasabi-changer", turn: 0, flip: FLIP, autoTurn: false },
    { uid: "s2", defId: "straight-full", turn: 0, flip: false, autoTurn: false },
    { uid: "s3", defId: "straight-full", turn: 0, flip: false, autoTurn: false },
  ],
};

async function injectTrack(page, saved) {
  await page.evaluate(async (value) => {
    const request = indexedDB.open("mini4qu", 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains("tracks")) db.createObjectStore("tracks", { keyPath: "id" });
      if (!db.objectStoreNames.contains("drafts")) db.createObjectStore("drafts", { keyPath: "id" });
    };
    const db = await new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const tx = db.transaction("tracks", "readwrite");
    tx.objectStore("tracks").put({ id: value.id, name: value.name, updatedAt: value.updatedAt, track: value });
    await new Promise((resolve, reject) => {
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  }, saved);
}

(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: CHROME });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(String(error?.stack || error)));

  await page.goto(`${BASE_URL}/?seed=${Date.now()}`, { waitUntil: "domcontentloaded", timeout: 60000 });
  await injectTrack(page, track);
  await page.goto(`${BASE_URL}/simulator?seed=${Date.now()}`, { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForFunction((id) => window.__simSavedTrackPicker?.ids().includes(id), track.id, { timeout: 30000 });
  await page.evaluate((id) => window.__simSavedTrackPicker.select(id), track.id);
  await page.waitForFunction((name) => document.body.innerText.includes(name) && Boolean(window.__sim3dE2E), track.name, { timeout: 30000 });
  const telemetryVersion = await page.evaluate(() => window.__sim3dE2E?.telemetryVersion ?? null);
  if (telemetryVersion !== 2) {
    throw new Error(`telemetryVersion=${telemetryVersion}; the server is serving an old bundle`);
  }

  // 正接从 lane3 起飞；镜像后坡道左右翻转，起飞车道镜像到 lane1（第 2 道）。
  await page.click(FLIP ? 'button[title="第 2 车道"]' : 'button[title="第 4 车道"]');
  // 跟随视角把车放大，腾空/落地更清楚。
  await page.click('button:has-text("跟随")').catch(() => {});
  await page.click('button[aria-label="重置"]');
  await page.evaluate((changerUid) => {
    if (window.__musaSampler?.raf) cancelAnimationFrame(window.__musaSampler.raf);
    const sampler = { active: true, raf: 0, records: [] };
    window.__musaSampler = sampler;
    const tick = () => {
      if (!sampler.active) return;
      const data = window.__sim3dE2E;
      if (data && Number.isFinite(data.x)) {
        sampler.records.push({
          x: data.x, y: data.y, z: data.z, t: data.t, uid: data.uid ?? null,
          airborne: Boolean(data.airborne), laneIndex: data.laneIndex ?? null,
          speed: data.speed,
        });
      }
      sampler.raf = requestAnimationFrame(tick);
    };
    sampler.raf = requestAnimationFrame(tick);
  }, CHANGER_UID);
  await page.click('button[aria-label="播放"]');

  const captured = {};
  const deadline = Date.now() + RUN_MS;
  while (Date.now() < deadline && Object.keys(captured).length < 3) {
    await page.waitForTimeout(40);
    // Pause first, then read telemetry: the DOM/HUD and the recorded sample now
    // describe the same frozen frame instead of drifting by one animation frame.
    await page.click('button[aria-label="暂停"]').catch(() => {});
    const sample = await page.evaluate(() => {
      const data = window.__sim3dE2E;
      if (!data || !Number.isFinite(data.x)) return null;
      return {
        x: data.x, y: data.y, z: data.z, t: data.t, uid: data.uid ?? null,
        airborne: Boolean(data.airborne), laneIndex: data.laneIndex ?? null,
        speed: data.speed,
      };
    });
    if (!sample) continue;
    const inMusa = sample.uid === CHANGER_UID;
    if (inMusa && !sample.airborne && sample.y > 0.12 && !captured.climb) {
      await page.screenshot({ path: path.join(OUT_DIR, `musasabi-3d-climb${suffix}.png`) });
      captured.climb = sample;
    } else if (inMusa && sample.airborne && sample.y > 0.18 && !captured.air) {
      await page.screenshot({ path: path.join(OUT_DIR, `musasabi-3d-airborne${suffix}.png`) });
      captured.air = sample;
    } else if (inMusa && !sample.airborne && sample.laneIndex === 6 && !captured.land) {
      await page.screenshot({ path: path.join(OUT_DIR, `musasabi-3d-landing${suffix}.png`) });
      captured.land = sample;
    }
    await page.click('button[aria-label="播放"]').catch(() => {});
  }
  await page.click('button[aria-label="暂停"]').catch(() => {});
  const records = await page.evaluate(() => {
    const sampler = window.__musaSampler;
    if (!sampler) return [];
    sampler.active = false;
    cancelAnimationFrame(sampler.raf);
    return sampler.records;
  });
  const airRecords = records.filter((item) => item.airborne && item.uid === CHANGER_UID);
  const musaRecords = records.filter((item) => item.uid === CHANGER_UID);
  const summarize = (list) => list.length ? {
    count: list.length,
    x: [Number(Math.min(...list.map((i) => i.x)).toFixed(2)), Number(Math.max(...list.map((i) => i.x)).toFixed(2))],
    y: [Number(Math.min(...list.map((i) => i.y)).toFixed(3)), Number(Math.max(...list.map((i) => i.y)).toFixed(3))],
    lanes: [...new Set(list.map((i) => i.laneIndex))],
  } : null;
  const result = {
    captured: Object.keys(captured),
    samples: musaRecords.length,
    musa: summarize(musaRecords),
    airFrames: airRecords.length,
    peakY: Number(airRecords.reduce((max, item) => Math.max(max, item.y), 0).toFixed(3)),
    errors,
  };
  console.log(JSON.stringify(result, null, 2));
  await browser.close();
  if (errors.length || Object.keys(captured).length < 3 || airRecords.length === 0) process.exit(1);
})().catch((error) => { console.error(error); process.exit(1); });
