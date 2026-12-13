/**
 * Real-browser regression for chase-camera yaw snaps at high driving speed.
 * The follow camera's smoothed target legitimately lags the car by roughly
 * speed * 0.18s. The old teleport guard compared that lag to a fixed 1.2 m
 * threshold, so at ~8 m/s it misclassified normal following as a teleport and
 * hard-snapped yaw by 25-33 deg mid-lap. Detect teleports from the car's own
 * per-frame movement instead, and gate this scenario at both 1x and 2x
 * playback rates (respawn frames are excluded like the other E2E gates).
 */
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "@playwright/test");

const BASE_URL = process.env.SIM_E2E_BASE_URL ?? "http://127.0.0.1:3108";
const CHROME = process.env.CHROME_PATH ?? "C:/Program Files/Google/Chrome/Application/chrome.exe";
const RUN_MS = Number(process.env.SIM_CAMERA_HIGH_SPEED_RUN_MS ?? 15000);
const MAX_YAW_STEP_DEG = Number(process.env.SIM_CAMERA_HIGH_SPEED_MAX_DEG ?? 10);

function shortestAngleDelta(from, to) {
  let delta = (to - from) % (Math.PI * 2);
  if (delta > Math.PI) delta -= Math.PI * 2;
  if (delta < -Math.PI) delta += Math.PI * 2;
  return delta;
}

async function clickExact(page, label) {
  for (const button of await page.$$('button')) {
    if (((await button.textContent()) || "").trim() === label) {
      await button.click();
      return;
    }
  }
  throw new Error(`button not found: ${label}`);
}

async function main() {
  const browser = await chromium.launch({ headless: true, executablePath: CHROME });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const rates = (process.env.SIM_CAMERA_HIGH_SPEED_RATES ?? "1,2").split(",").map(Number).filter((rate) => rate === 1 || rate === 2);
  const reports = [];
  try {
    await page.goto(`${BASE_URL}/simulator?camFast=${Date.now()}`, { waitUntil: "domcontentloaded", timeout: 60000 });
    await page.waitForFunction(() => window.__sim3dE2E?.telemetryVersion === 2, undefined, { timeout: 30000 });
    await clickExact(page, "跟随");
    await page.locator('button[aria-label="调校参数"]').click();
    const sliders = page.locator('input[type="range"]');
    await sliders.nth(0).fill("15");
    await sliders.nth(1).fill("8");
    for (const rate of rates) {
      await clickExact(page, rate === 2 ? "2×" : "1×");
      await page.evaluate(() => {
        window.__camFastRecords = [];
        window.__camFastActive = true;
        const tick = () => {
          if (!window.__camFastActive) return;
          const cam = window.__sim3dCameraE2E;
          const tel = window.__sim3dE2E;
          if (cam && Number.isFinite(cam.yaw)) {
            window.__camFastRecords.push({ ms: cam.t, yaw: cam.yaw, t: tel?.t, progress: tel?.progress, speed: tel?.speed });
          }
          window.__camFastRaf = requestAnimationFrame(tick);
        };
        window.__camFastRaf = requestAnimationFrame(tick);
      });
      await page.click('button[aria-label="播放"]');
      await page.waitForTimeout(RUN_MS);
      await page.click('button[aria-label="暂停"]');

      const records = await page.evaluate(() => window.__camFastRecords);
      const bigSteps = [];
      let maxStep = 0;
      let respawns = 0;
      for (let index = 1; index < records.length; index++) {
        const previous = records[index - 1];
        const current = records[index];
        if (!Number.isFinite(current.t) || current.t <= previous.t + 1e-6) continue;
        // Progress rewinds to zero on a genuine off-track respawn; the chase
        // camera intentionally hard-aligns to the spawn heading on that frame.
        if (Number.isFinite(current.progress) && Number.isFinite(previous.progress) && current.progress < previous.progress - 0.5) {
          respawns++;
          continue;
        }
        const stepDeg = Math.abs(shortestAngleDelta(previous.yaw, current.yaw)) * 180 / Math.PI;
        maxStep = Math.max(maxStep, stepDeg);
        if (stepDeg > MAX_YAW_STEP_DEG) {
          bigSteps.push({ index, stepDeg: Math.round(stepDeg * 100) / 100, t: current.t, speed: current.speed, progress: current.progress });
        }
      }
      const maxSpeed = Math.max(0, ...records.map((record) => record.speed ?? 0));
      const progressStart = records.find((record) => Number.isFinite(record.progress))?.progress ?? 0;
      const progressEnd = records.at(-1)?.progress ?? 0;
      const pass = records.length > 200 && maxSpeed > 6 && progressEnd - progressStart > 30 && bigSteps.length === 0;
      reports.push({
        rate,
        samples: records.length,
        maxSpeed: Math.round(maxSpeed * 100) / 100,
        maxYawStep: Math.round(maxStep * 100) / 100,
        progressStart,
        progressEnd,
        respawns,
        bigSteps: bigSteps.slice(0, 10),
        pass,
      });
      // Reset for the next rate: cancel the sampler and respawn at the start.
      await page.evaluate(() => { window.__camFastActive = false; cancelAnimationFrame(window.__camFastRaf); });
      await page.click('button[aria-label="重置"]');
      await page.waitForFunction(() => (window.__sim3dE2E?.t ?? 0) < 0.2, undefined, { timeout: 15000 });
    }
    const pass = reports.length > 0 && reports.every((report) => report.pass);
    const report = {
      generatedAt: new Date().toISOString(),
      baseUrl: BASE_URL,
      maxYawStepDeg: MAX_YAW_STEP_DEG,
      rates: reports,
      pass,
    };
    console.log('CAMERA_HIGH_SPEED', JSON.stringify(report));
    if (!pass) process.exitCode = 1;
  } finally {
    await browser.close().catch(() => {});
  }
}

main().catch((error) => { console.error('FATAL', error); process.exitCode = 1; });
