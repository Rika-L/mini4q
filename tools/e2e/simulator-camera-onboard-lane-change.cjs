/**
 * Real-browser regression for onboard (car-mounted) camera yaw whips when the
 * lane is changed while driving fast. CameraRig renders before the remounted
 * Vehicle, so the first frame after a lane change still carries the previous
 * spawn's stale pose. The old code cleared onboardYawState.ready on the reset
 * event, which made the next frame hard-align to the stale heading and then
 * sweep back (~18 deg/frame, up to ~92 deg misalignment). Hold the recorded
 * yaw state through the stale frame and let the existing rate-limited follow
 * smooth onto the new spawn heading.
 */
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "@playwright/test");

const BASE_URL = process.env.SIM_E2E_BASE_URL ?? "http://127.0.0.1:3108";
const CHROME = process.env.CHROME_PATH ?? "C:/Program Files/Google/Chrome/Application/chrome.exe";
const MAX_YAW_STEP_DEG = Number(process.env.SIM_CAMERA_ONBOARD_MAX_DEG ?? 10);
// Judge camera yaw by angular velocity in SIMULATED time, not raw degrees per
// frame: the camera cap is 5 rad/s per sim second (scaled by playback rate),
// so at 2x a real-time rate up to ~573 deg/s is faithful tracking. Dividing
// by the playback rate normalises both rates to the same ~286 deg/s ceiling.
// The original S352 bug (~18 deg/16ms = ~1080 deg/s at 1x) is still caught.
const MAX_YAW_RATE_DEG_PER_SEC = Number(process.env.SIM_CAMERA_ONBOARD_MAX_RATE ?? 360);
const RATES = (process.env.SIM_CAMERA_ONBOARD_RATES ?? "0.5,1,2").split(",").map(Number).filter((rate) => rate === 0.5 || rate === 1 || rate === 2);
const DRIVE_MS = Number(process.env.SIM_CAMERA_ONBOARD_DRIVE_MS ?? 2500);
const LANE_SETTLE_MS = Number(process.env.SIM_CAMERA_ONBOARD_LANE_MS ?? 1200);
const LANES = [2, 3, 1, 4, 0];

function shortestAngleDelta(from, to) {
  let delta = (to - from) % (Math.PI * 2);
  if (delta > Math.PI) delta -= Math.PI * 2;
  if (delta < -Math.PI) delta += Math.PI * 2;
  return delta;
}

async function clickButton(page, text) {
  for (const button of await page.$$("button")) {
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
    await page.goto(`${BASE_URL}/simulator?onboardLane=${Date.now()}`, { waitUntil: "domcontentloaded", timeout: 60000 });
    await page.waitForFunction(() => window.__sim3dE2E?.telemetryVersion === 2, undefined, { timeout: 30000 });
    await page.locator('button[aria-label="调校参数"]').click();
    const sliders = page.locator('input[type="range"]');
    await sliders.nth(0).fill("15");
    await sliders.nth(1).fill("8");
    await page.locator('button[aria-label="调校参数"]').click();

    const reports = [];
    for (const rate of RATES) {
      await clickButton(page, "小车视角");
      await clickButton(page, rate === 2 ? "2×" : rate === 0.5 ? "0.5×" : "1×");
      await page.evaluate(() => {
      window.__onboardLaneRecords = [];
      const tick = () => {
        const cam = window.__sim3dCameraE2E;
        const tel = window.__sim3dE2E;
        if (cam && Number.isFinite(cam.yaw) && Array.isArray(tel?.forward)) {
          window.__onboardLaneRecords.push({
            ms: cam.t, yaw: cam.yaw, mode: cam.mode, t: tel.t, progress: tel.progress,
            speed: tel.speed, lane: tel.lane,
            carYaw: Math.atan2(tel.forward[0], tel.forward[2]),
          });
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

      const records = await page.evaluate(() => window.__onboardLaneRecords);
    let maxStepDeg = 0;
    let maxYawRate = 0;
    const bigSteps = [];
    let lastLane = null;
    let lastLaneSwitchMs = 0;
    let laneSwitches = 0;
    // An off-track respawn intentionally re-aligns the camera with the spawn
    // heading; exclude that frame and a short settle window, matching the
    // other camera gates. Lane-change transitions themselves are not exempt.
    let respawnSettleUntil = -1;
    for (let index = 1; index < records.length; index++) {
      const previous = records[index - 1];
      const current = records[index];
      if (Number.isFinite(current.progress) && Number.isFinite(previous.progress) && current.progress < previous.progress - 0.5) {
        respawnSettleUntil = index + 12;
        continue;
      }
      if (index < respawnSettleUntil) continue;
      const stepDeg = Math.abs(shortestAngleDelta(previous.yaw, current.yaw)) * 180 / Math.PI;
      maxStepDeg = Math.max(maxStepDeg, stepDeg);
      const dtSec = (current.ms - previous.ms) / 1000;
      const yawRate = dtSec > 0 ? stepDeg / dtSec : 0;
      const simYawRate = yawRate / rate;
      maxYawRate = Math.max(maxYawRate, yawRate);
      if (simYawRate > MAX_YAW_RATE_DEG_PER_SEC) {
        bigSteps.push({ index, stepDeg: Math.round(stepDeg * 100) / 100, simYawRateDegPerSec: Math.round(simYawRate), dtMs: Math.round(dtSec * 1000), t: current.t, lane: current.lane, progress: current.progress, speed: current.speed });
      }
      if (current.lane !== lastLane) {
        laneSwitches++;
        lastLane = current.lane;
        lastLaneSwitchMs = current.ms;
      }
    }
    const maxSpeed = Math.max(0, ...records.map((record) => record.speed ?? 0));
    const progressEnd = records.at(-1)?.progress ?? 0;
    const pass = records.length > 300 && maxSpeed > 6 && laneSwitches >= LANES.length && progressEnd > 2 && bigSteps.length === 0;
      const report = {
      generatedAt: new Date().toISOString(),
      baseUrl: BASE_URL,
      rate,
      maxYawStepDeg: MAX_YAW_STEP_DEG,
      maxYawRateDegPerSec: MAX_YAW_RATE_DEG_PER_SEC,
      samples: records.length,
      maxSpeed: Math.round(maxSpeed * 100) / 100,
      laneSwitches,
      progressEnd: Math.round(progressEnd * 100) / 100,
      observedMaxStepDeg: Math.round(maxStepDeg * 100) / 100,
      observedMaxYawRateDegPerSec: Math.round(maxYawRate),
      bigSteps: bigSteps.slice(0, 20),
      pass,
    };
      reports.push(report);
    }
    const pass = reports.length > 0 && reports.every((report) => report.pass);
    console.log("CAMERA_ONBOARD_LANE_CHANGE", JSON.stringify({ rates: reports, pass }));
    if (!pass) process.exitCode = 1;
  } finally {
    await browser.close().catch(() => {});
  }
}

main().catch((error) => { console.error("FATAL", error); process.exitCode = 1; });
