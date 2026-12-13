/**
 * Real-browser regression for chase-camera yaw whips on lane changes.
 * A lane change re-anchors the follow camera to the new spawn. Older variants
 * hard-snapped the smoothed yaw to the new heading, which produced a visible
 * whip; the current implementation eases it under a frame-rate-independent
 * cap. This gate drives fast laps at every supported playback rate, changes
 * through all lanes, and requires every observed yaw step to stay bounded.
 * Genuine off-track respawns are excluded because they intentionally snap.
 */
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "@playwright/test");

const BASE_URL = process.env.SIM_E2E_BASE_URL ?? "http://127.0.0.1:3108";
const CHROME = process.env.CHROME_PATH ?? "C:/Program Files/Google/Chrome/Application/chrome.exe";
const MAX_YAW_STEP_DEG = Number(process.env.SIM_CAMERA_FOLLOW_LANE_MAX_DEG ?? 32);
const RATES = (process.env.SIM_CAMERA_FOLLOW_LANE_RATES ?? "0.5,1,2").split(",").map(Number).filter((rate) => rate === 0.5 || rate === 1 || rate === 2);
const DRIVE_MS = Number(process.env.SIM_CAMERA_FOLLOW_LANE_DRIVE_MS ?? 2500);
const LANE_SETTLE_MS = Number(process.env.SIM_CAMERA_FOLLOW_LANE_SETTLE_MS ?? 1200);
const LANES = [2, 3, 1, 4, 0];

function shortestAngleDelta(from, to) {
  let delta = (to - from) % (Math.PI * 2);
  if (delta > Math.PI) delta -= Math.PI * 2;
  if (delta < -Math.PI) delta += Math.PI * 2;
  return delta;
}

async function clickExact(page, label) {
  for (const button of await page.$$("button")) {
    if (((await button.textContent()) || "").includes(label)) {
      await button.click();
      return;
    }
  }
  throw new Error(`button not found: ${label}`);
}

async function main() {
  const browser = await chromium.launch({ headless: true, executablePath: CHROME });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const reports = [];
  try {
    await page.goto(`${BASE_URL}/simulator?followLane=${Date.now()}`, { waitUntil: "domcontentloaded", timeout: 60000 });
    await page.waitForFunction(() => window.__sim3dE2E?.telemetryVersion === 2, undefined, { timeout: 30000 });
    await clickExact(page, "跟随");
    await page.locator('button[aria-label="调校参数"]').click();
    const sliders = page.locator('input[type="range"]');
    await sliders.nth(0).fill("15");
    await sliders.nth(1).fill("8");
    await clickExact(page, "跟随");
    await page.locator('button[aria-label="调校参数"]').click();
    for (const rate of RATES) {
      await clickExact(page, rate === 2 ? "2×" : rate === 0.5 ? "0.5×" : "1×");
      await page.evaluate(() => {
        window.__followLaneRecords = [];
        const tick = () => {
          const cam = window.__sim3dCameraE2E, tel = window.__sim3dE2E;
          if (cam && Number.isFinite(cam.yaw)) {
            window.__followLaneRecords.push({ ms: cam.t, yaw: cam.yaw, progress: tel?.progress, lane: tel?.lane, speed: tel?.speed, simT: tel?.t });
          }
          requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      });
      await page.click('button[aria-label="播放"]');
      await page.waitForTimeout(DRIVE_MS);
      for (const lane of LANES) {
        await page.click(`button[title="第 ${lane + 1} 车道"]`);
        await page.waitForTimeout(LANE_SETTLE_MS);
      }
      await page.click('button[aria-label="暂停"]');
      const records = await page.evaluate(() => window.__followLaneRecords);
      let maxStep = 0;
      let respawns = 0;
      const bigSteps = [];
      for (let index = 1; index < records.length; index++) {
        const previous = records[index - 1], current = records[index];
        if (!Number.isFinite(current.simT) || current.simT <= previous.simT + 1e-6) continue;
        if (Number.isFinite(current.progress) && Number.isFinite(previous.progress) && current.progress < previous.progress - 0.5) {
          respawns++;
          continue;
        }
        const stepDeg = Math.abs(shortestAngleDelta(previous.yaw, current.yaw)) * 180 / Math.PI;
        maxStep = Math.max(maxStep, stepDeg);
        if (stepDeg > MAX_YAW_STEP_DEG) bigSteps.push({ index, stepDeg: Math.round(stepDeg * 100) / 100, t: current.simT, lane: current.lane, speed: current.speed });
      }
      const maxSpeed = Math.max(0, ...records.map((record) => record.speed ?? 0));
      const laneSwitches = new Set(records.map((record) => record.lane)).size;
      reports.push({
        rate,
        samples: records.length,
        maxSpeed: Math.round(maxSpeed * 100) / 100,
        laneSwitches,
        respawns,
        maxYawStep: Math.round(maxStep * 100) / 100,
        bigSteps: bigSteps.slice(0, 10),
        pass: records.length > 200 && maxSpeed > 6 && laneSwitches > 3 && bigSteps.length === 0,
      });
      await page.click('button[aria-label="重置"]');
      await page.waitForFunction(() => (window.__sim3dE2E?.t ?? 0) < 0.2, undefined, { timeout: 15000 });
    }
    const pass = reports.length > 0 && reports.every((report) => report.pass);
    console.log('CAMERA_FOLLOW_LANE', JSON.stringify({ generatedAt: new Date().toISOString(), baseUrl: BASE_URL, maxYawStepDeg: MAX_YAW_STEP_DEG, rates: reports, pass }));
    if (!pass) process.exitCode = 1;
  } finally {
    await browser.close().catch(() => {});
  }
}

main().catch((error) => { console.error(error); process.exit(1); });
