// 飞行轨迹图：从真实浏览器模拟器逐帧采集遥测后绘制，不使用硬编码采样数组。
const path = require("node:path");
const { chromium } = require("@playwright/test");

const BASE_URL = process.env.SIM_E2E_BASE_URL ?? "http://127.0.0.1:3101";
const CHROME = process.env.CHROME_PATH ?? "C:/Program Files/Google/Chrome/Application/chrome.exe";
const OUT = path.resolve("docs/research/images/musasabi/musasabi-flight-trace.png");
const CHANGER_UID = "musa";
const RUN_MS = Number(process.env.SIM_MUSA_RUN_MS ?? 30000);

const track = {
  version: 1,
  id: `e2e-musasabi-trace-${Date.now()}`,
  name: "飞鼠换道器真机飞行轨迹",
  rails: 5,
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
  pieces: [
    { uid: "start", defId: "start", turn: 0, flip: false, autoTurn: false, free: { x: 0, y: 0, heading: 0 } },
    { uid: "s0", defId: "straight-full", turn: 0, flip: false, autoTurn: false },
    { uid: "s1", defId: "straight-full", turn: 0, flip: false, autoTurn: false },
    { uid: CHANGER_UID, defId: "musasabi-changer", turn: 0, flip: false, autoTurn: false },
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
    await new Promise((resolve, reject) => { tx.oncomplete = resolve; tx.onerror = () => reject(tx.error); });
    db.close();
  }, saved);
}

(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: CHROME });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await page.goto(`${BASE_URL}/?seed=${Date.now()}`, { waitUntil: "domcontentloaded", timeout: 60000 });
    await injectTrack(page, track);
    await page.goto(`${BASE_URL}/simulator?seed=${Date.now()}`, { waitUntil: "domcontentloaded", timeout: 60000 });
    await page.waitForFunction((id) => window.__simSavedTrackPicker?.ids().includes(id), track.id, { timeout: 30000 });
    await page.evaluate((id) => window.__simSavedTrackPicker.select(id), track.id);
    await page.waitForFunction((name) => document.body.innerText.includes(name) && Boolean(window.__sim3dE2E), track.name, { timeout: 30000 });
    const version = await page.evaluate(() => window.__sim3dE2E?.telemetryVersion ?? null);
    if (version !== 2) throw new Error(`telemetryVersion=${version}; stale server bundle`);

    await page.click('button[title="第 4 车道"]');
    await page.click('button[aria-label="重置"]');
    await page.evaluate((uid) => {
      if (window.__traceSampler?.raf) cancelAnimationFrame(window.__traceSampler.raf);
      const sampler = { active: true, raf: 0, records: [] };
      window.__traceSampler = sampler;
      const tick = () => {
        if (!sampler.active) return;
        const data = window.__sim3dE2E;
        if (data && Number.isFinite(data.x) && data.uid === uid) {
          sampler.records.push({ x: data.x, y: data.y, airborne: Boolean(data.airborne), laneIndex: data.laneIndex ?? null });
        }
        sampler.raf = requestAnimationFrame(tick);
      };
      sampler.raf = requestAnimationFrame(tick);
    }, CHANGER_UID);
    await page.click('button[aria-label="播放"]');

    let records = [];
    const deadline = Date.now() + RUN_MS;
    while (Date.now() < deadline) {
      await page.waitForTimeout(40);
      const state = await page.evaluate(() => ({
        count: window.__traceSampler?.records.length ?? 0,
        done: window.__sim3dE2E ? (window.__sim3dE2E.x > 8.2 || window.__sim3dE2E.uid !== "musa") : false,
      }));
      if (state.count > 20 && state.done) break;
    }
    await page.click('button[aria-label="暂停"]').catch(() => {});
    records = await page.evaluate(() => {
      const sampler = window.__traceSampler;
      if (!sampler) return [];
      sampler.active = false;
      cancelAnimationFrame(sampler.raf);
      return sampler.records;
    });
    if (records.length < 20) throw new Error(`只采集到 ${records.length} 帧遥测`);
    const air = records.filter((point) => point.airborne);
    if (!air.length) throw new Error("遥测中没有 airborne 帧");
    const peak = Math.max(...air.map((point) => point.y));
    console.log(JSON.stringify({ frames: records.length, airFrames: air.length, peakY: Number(peak.toFixed(3)) }));

    await page.setContent(`<!doctype html><body style="margin:0;background:#fff;font:14px sans-serif;color:#111">
      <div style="padding:14px 20px;font-size:19px;font-weight:700">飞鼠换道器飞行轨迹（浏览器模拟器逐帧遥测实测）</div>
      <div style="padding:0 20px 10px;color:#555">横轴 = 赛道 x（米）；纵轴 = 车高（米）。灰色 = 爬坡/着地，橙色 = airborne 遥测，蓝色 = 落地坡下坡（lane6）。共 ${records.length} 帧、${air.length} 帧腾空、峰值 ${peak.toFixed(3)} m。</div>
      <canvas id="c" width="1160" height="560" style="margin:0 20px;border:1px solid #ccd"></canvas>
    </body>`);
    await page.evaluate(({ records, peak }) => {
      const canvas = document.getElementById("c");
      const ctx = canvas.getContext("2d");
      const left = 60, right = 1110, top = 40, bottom = 510;
      const xMin = Math.min(...records.map((p) => p.x)) - 0.1;
      const xMax = Math.max(...records.map((p) => p.x)) + 0.1;
      const yMin = 0, yMax = Math.max(0.24, peak + 0.01);
      const px = (x) => left + (x - xMin) / (xMax - xMin) * (right - left);
      const py = (y) => bottom - (y - yMin) / (yMax - yMin) * (bottom - top);
      ctx.strokeStyle = "#e5e7eb";
      ctx.fillStyle = "#666";
      ctx.font = "12px sans-serif";
      for (let step = 0; step <= 6; step++) {
        const y = (yMax / 6) * step;
        ctx.beginPath(); ctx.moveTo(left, py(y)); ctx.lineTo(right, py(y)); ctx.stroke();
        ctx.fillText(y.toFixed(2), 20, py(y) + 4);
      }
      ctx.fillStyle = "#333";
      ctx.fillText("车高 y (m)", 20, 30);
      ctx.fillText("赛道 x (m)", right - 60, bottom + 40);
      const airStart = records.findIndex((p) => p.airborne);
      const airEnd = records.map((p) => p.airborne).lastIndexOf(true);
      const groups = [
        { points: records.slice(0, airStart + 1), color: "#6b7280" },
        { points: records.slice(airStart, airEnd + 1), color: "#d97706" },
        { points: records.slice(airEnd), color: "#2563eb" },
      ];
      for (const group of groups) {
        if (group.points.length < 2) continue;
        ctx.strokeStyle = group.color; ctx.lineWidth = 3; ctx.beginPath();
        group.points.forEach((point, index) => {
          const command = index ? "lineTo" : "moveTo";
          ctx[command](px(point.x), py(point.y));
        });
        ctx.stroke();
      }
      ctx.fillStyle = "#d97706"; ctx.fillText("腾空弹道（airborne=true）", px(records[airStart].x), py(peak));
      ctx.fillStyle = "#2563eb"; ctx.fillText("落地坡下坡", px(records[Math.min(airEnd + 4, records.length - 1)].x), py(records[Math.min(airEnd + 4, records.length - 1)].y));
    }, { records, peak });
    await page.locator("#c").screenshot({ path: OUT });
    console.log(JSON.stringify({ out: OUT }));
  } finally {
    await browser.close();
  }
})().catch((error) => { console.error(error); process.exit(1); });
