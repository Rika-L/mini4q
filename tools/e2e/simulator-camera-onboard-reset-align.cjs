/**
 * Real-browser regression for first-person alignment after a reset that
 * follows a chase-camera stint with mid-drive playback-rate switches.
 * A reset teleports the car to the spawn heading; there is no camera
 * continuity to preserve, so the onboard view must align immediately. The
 * old code treated reset like a lane change and eased a stale chase yaw back
 * over ~0.4s, leaving the view ~142 deg away from the car's nose at speed.
 */
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "@playwright/test");

const BASE_URL = process.env.SIM_E2E_BASE_URL ?? "http://127.0.0.1:3108";
const CHROME = process.env.CHROME_PATH ?? "C:/Program Files/Google/Chrome/Application/chrome.exe";
const DRIVE_MS = Number(process.env.SIM_ONBOARD_RESET_DRIVE_MS ?? 3000);
const MAX_ALIGN_DEG = Number(process.env.SIM_ONBOARD_RESET_MAX_ALIGN_DEG ?? 15);
const MAX_SETTLE_FRAMES = Number(process.env.SIM_ONBOARD_RESET_MAX_SETTLE_FRAMES ?? 3);

function shortestAngleDelta(from, to) {
  let delta = (to - from) % (Math.PI * 2);
  if (delta > Math.PI) delta -= Math.PI * 2;
  if (delta < -Math.PI) delta += Math.PI * 2;
  return delta;
}

async function main() {
  const browser = await chromium.launch({ headless: true, executablePath: CHROME });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  try {
    await page.goto(`${BASE_URL}/simulator?onboardReset=${Date.now()}`, { waitUntil: "domcontentloaded", timeout: 60000 });
    await page.waitForFunction(() => window.__sim3dE2E?.telemetryVersion === 2, undefined, { timeout: 30000 });
    await page.locator('button[aria-label="调校参数"]').click();
    const sliders = page.locator('input[type="range"]');
    await sliders.nth(0).fill("15");
    await sliders.nth(1).fill("8");
    await page.locator('button[aria-label="调校参数"]').click();

    // Build up a stale chase yaw and change rates mid-drive, then switch to
    // onboard while paused and reset back to the spawn pose.
    await page.getByRole("button", { name: "跟随", exact: true }).click();
    await page.getByRole("button", { name: "1×", exact: true }).click();
    await page.click('button[aria-label="重置"]');
    await page.waitForFunction(() => (window.__sim3dE2E?.t ?? 0) < 0.2, undefined, { timeout: 15000 });
    await page.click('button[aria-label="播放"]');
    await page.waitForTimeout(DRIVE_MS);
    await page.getByRole("button", { name: "2×", exact: true }).click();
    await page.waitForTimeout(DRIVE_MS);
    await page.getByRole("button", { name: "0.5×", exact: true }).click();
    await page.waitForTimeout(DRIVE_MS);
    await page.click('button[aria-label="暂停"]');

    await page.getByRole("button", { name: "小车视角", exact: true }).click();
    await page.waitForFunction(() => window.__sim3dCameraE2E?.mode === "onboard", undefined, { timeout: 15000 });
    await page.getByRole("button", { name: "1×", exact: true }).click();
    await page.click('button[aria-label="重置"]');
    await page.waitForFunction(() => (window.__sim3dE2E?.t ?? 0) < 0.2, undefined, { timeout: 15000 });

    await page.evaluate(() => {
      window.__onboardResetRecords = [];
      const tick = () => {
        const camera = window.__sim3dCameraE2E;
        const telemetry = window.__sim3dE2E;
        if (camera && camera.mode === "onboard" && Number.isFinite(camera.yaw) &&
            telemetry && Number.isFinite(telemetry.yaw)) {
          window.__onboardResetRecords.push({
            t: telemetry.t, yaw: camera.yaw, carYaw: telemetry.yaw,
            speed: telemetry.speed, progress: telemetry.progress,
          });
        }
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    await page.click('button[aria-label="播放"]');
    await page.waitForTimeout(DRIVE_MS);
    await page.click('button[aria-label="暂停"]');

    const records = await page.evaluate(() => window.__onboardResetRecords);
    const startProgress = records[0]?.progress ?? 0;
    const endProgress = records.at(-1)?.progress ?? 0;
    const advanced = endProgress - startProgress;
    const maxSpeed = Math.max(0, ...records.map((record) => record.speed ?? 0));
    let worstAlignDeg = 0;
    let worstStepDeg = 0;
    let settleFrames = 0;
    for (let index = 0; index < records.length; index++) {
      const record = records[index];
      const errorDeg = Math.abs(shortestAngleDelta(record.carYaw, record.yaw)) * 180 / Math.PI;
      worstAlignDeg = Math.max(worstAlignDeg, errorDeg);
      if (index > 0) {
        worstStepDeg = Math.max(worstStepDeg,
          Math.abs(shortestAngleDelta(records[index - 1].yaw, record.yaw)) * 180 / Math.PI);
      }
      if ((record.speed ?? 0) > 0.2 && errorDeg > MAX_ALIGN_DEG) settleFrames++;
    }
    // Require the car to actually drive away from the spawn: a parked car
    // would be perfectly aligned and pass without testing the reset path.
    const pass = records.length > 100 && advanced > 10 && maxSpeed > 2 && worstAlignDeg <= MAX_ALIGN_DEG &&
      settleFrames <= MAX_SETTLE_FRAMES && worstStepDeg <= 10;
    console.log("CAMERA_ONBOARD_RESET_ALIGN", JSON.stringify({
      generatedAt: new Date().toISOString(),
      baseUrl: BASE_URL,
      samples: records.length,
      advancedM: Math.round(advanced * 100) / 100,
      maxSpeed: Math.round(maxSpeed * 100) / 100,
      worstAlignDeg: Math.round(worstAlignDeg * 100) / 100,
      worstStepDeg: Math.round(worstStepDeg * 100) / 100,
      settleFrames,
      maxAlignDeg: MAX_ALIGN_DEG,
      maxSettleFrames: MAX_SETTLE_FRAMES,
      pass,
    }));
    if (!pass) process.exitCode = 1;
  } finally {
    await browser.close().catch(() => {});
  }
}

main().catch((error) => { console.error(error); process.exit(1); });
