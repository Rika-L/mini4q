/**
 * Real-browser regression for camera yaw whips when switching drive camera
 * modes while the car is moving. Entering onboard must start its smoothed yaw
 * from the car's live heading; reusing a stale yaw from a previous onboard
 * stint produced a ~170 deg whip (observed switching follow -> onboard
 * mid-drive). The follow camera trails the car by design, so the raw step at
 * the transition is not gateable; instead require the first onboard frame to
 * align with the car heading and to settle without a sweep.
 */
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "@playwright/test");

const BASE_URL = process.env.SIM_E2E_BASE_URL ?? "http://127.0.0.1:3108";
const CHROME = process.env.CHROME_PATH ?? "C:/Program Files/Google/Chrome/Application/chrome.exe";
const MAX_ONBOARD_ALIGN_DEG = Number(process.env.SIM_CAMERA_TOGGLE_MAX_DEG ?? 15);
const MAX_ONBOARD_SETTLE_STEP_DEG = Number(process.env.SIM_CAMERA_TOGGLE_SETTLE_MAX_DEG ?? 6);
const SETTLE_MS = Number(process.env.SIM_CAMERA_TOGGLE_SETTLE_MS ?? 1200);

function shortestAngleDelta(from, to) {
  let delta = (to - from) % (Math.PI * 2);
  if (delta > Math.PI) delta -= Math.PI * 2;
  if (delta < -Math.PI) delta += Math.PI * 2;
  return delta;
}

async function clickButton(page, text) {
  for (const button of await page.$$('button')) {
    if (((await button.textContent()) || "").includes(text)) {
      await button.click();
      return;
    }
  }
  throw new Error(`button not found: ${text}`);
}

async function main() {
  const browser = await chromium.launch({ headless: true, executablePath: CHROME });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  try {
    await page.goto(`${BASE_URL}/simulator?camToggle=${Date.now()}`, { waitUntil: "domcontentloaded", timeout: 60000 });
    await page.waitForFunction(() => window.__sim3dE2E?.telemetryVersion === 2, undefined, { timeout: 30000 });
    await page.evaluate(() => {
      window.__camToggleRecords = [];
      const tick = () => {
        const cam = window.__sim3dCameraE2E;
        const tel = window.__sim3dE2E;
        if (cam && Number.isFinite(cam.yaw) && Array.isArray(tel?.forward)) {
          window.__camToggleRecords.push({
            ms: cam.t, mode: cam.mode, yaw: cam.yaw, t: tel?.t, progress: tel?.progress,
            carYaw: Math.atan2(tel.forward[0], tel.forward[2]),
          });
        }
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });

    await page.click('button[aria-label="播放"]');
    await page.waitForFunction(() => (window.__sim3dE2E?.t ?? 0) > 1.5, undefined, { timeout: 15000 });

    for (const mode of ['小车视角', '跟随', '小车视角', '跟随', '小车视角']) {
      await clickButton(page, mode);
      await page.waitForTimeout(SETTLE_MS);
    }

    const records = await page.evaluate(() => window.__camToggleRecords);
    const entries = [];
    let worstStep = 0;
    for (let index = 1; index < records.length; index++) {
      worstStep = Math.max(worstStep, Math.abs(shortestAngleDelta(records[index - 1].yaw, records[index].yaw)) * 180 / Math.PI);
      if (records[index].mode === 'onboard' && records[index - 1].mode !== 'onboard') {
        const firstAlignDeg = Math.abs(shortestAngleDelta(records[index].carYaw, records[index].yaw)) * 180 / Math.PI;
        let settleStepDeg = 0;
        for (let next = index + 1; next < Math.min(records.length, index + 10); next++) {
          settleStepDeg = Math.max(settleStepDeg, Math.abs(shortestAngleDelta(records[next - 1].yaw, records[next].yaw)) * 180 / Math.PI);
        }
        entries.push({
          index,
          firstAlignDeg: Math.round(firstAlignDeg * 100) / 100,
          settleStepDeg: Math.round(settleStepDeg * 100) / 100,
        });
      }
    }
    const progressStart = records.find((record) => Number.isFinite(record.progress))?.progress ?? 0;
    const progressEnd = records.at(-1)?.progress ?? 0;
    const pass = entries.length >= 2 &&
      entries.every((entry) => entry.firstAlignDeg <= MAX_ONBOARD_ALIGN_DEG && entry.settleStepDeg <= MAX_ONBOARD_SETTLE_STEP_DEG) &&
      progressEnd - progressStart > 5;
    const report = {
      generatedAt: new Date().toISOString(),
      baseUrl: BASE_URL,
      maxOnboardAlignDeg: MAX_ONBOARD_ALIGN_DEG,
      maxOnboardSettleStepDeg: MAX_ONBOARD_SETTLE_STEP_DEG,
      samples: records.length,
      worstYawStepDeg: Math.round(worstStep * 100) / 100,
      progressStart,
      progressEnd,
      onboardEntries: entries,
      pass,
    };
    console.log('CAMERA_MODE_TOGGLE', JSON.stringify(report));
    if (!pass) process.exitCode = 1;
  } finally {
    await browser.close().catch(() => {});
  }
}

main().catch((error) => { console.error('FATAL', error); process.exitCode = 1; });
