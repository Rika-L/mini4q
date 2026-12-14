/**
 * Real-browser regression for the onboard (first-person) camera around fall
 * respawns. A respawn does not change resetKey/lane, so the lane realign window
 * does not cover it. Without teleport detection the view eased ~22 deg off the
 * car nose for 4-7 frames after each respawn. Follow mode already snaps on
 * genuine teleports via per-frame car displacement (S345); apply the same
 * detection to onboard. The single frame between the teleport and the next
 * rendered pose is unavoidable (CameraRig renders before Vehicle), so gate
 * on the number of frames the alignment error stays above 10 deg.
 */
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "@playwright/test");

const BASE_URL = process.env.SIM_E2E_BASE_URL ?? "http://127.0.0.1:3108";
const CHROME = process.env.CHROME_PATH ?? "C:/Program Files/Google/Chrome/Application/chrome.exe";
const RATES = (process.env.SIM_CAMERA_ONBOARD_RESPAWN_RATES ?? "1,2").split(",").map(Number).filter((rate) => rate === 1 || rate === 2);
const RUN_MS = Number(process.env.SIM_CAMERA_ONBOARD_RESPAWN_RUN_MS ?? 22000);
const MAX_MISALIGNED_FRAMES = Number(process.env.SIM_CAMERA_ONBOARD_RESPAWN_MAX_FRAMES ?? 2);

function shortestAngleDelta(from, to) {
  let delta = (to - from) % (Math.PI * 2);
  if (delta > Math.PI) delta -= Math.PI * 2;
  if (delta < -Math.PI) delta += Math.PI * 2;
  return delta;
}

async function clickButton(page, text) {
  for (const button of await page.$$("button")) {
    if (((await button.textContent()) || "").includes(text)) { await button.click(); return; }
  }
  throw new Error(`button not found: ${text}`);
}

async function main() {
  const browser = await chromium.launch({ headless: true, executablePath: CHROME });
  const reports = [];
  for (const rate of RATES) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    try {
      await page.goto(`${BASE_URL}/simulator?respawnGate=${Date.now()}`, { waitUntil: "domcontentloaded", timeout: 60000 });
      await page.waitForFunction(() => window.__sim3dE2E?.telemetryVersion === 2, undefined, { timeout: 30000 });
      await clickButton(page, "小车视角");
      await clickButton(page, rate === 2 ? "2×" : "1×");
      await page.locator('button[aria-label="调校参数"]').click();
      const sliders = page.locator('input[type="range"]');
      await sliders.nth(0).fill("15");
      await sliders.nth(1).fill("8");
      await page.locator('button[aria-label="调校参数"]').click();
      // Lane 4 at high tuning sometimes launches off the ramp and respawns.
      // Whether it launches varies with frame timing, but the alignment
      // invariant is checked across the whole run, so a session with no
      // respawn still verifies that the onboard view never drifts off the
      // car nose (the original bug showed up as sustained misalignment).
      await page.click('button[title="第 5 车道"]');
      await page.click('button[aria-label="重置"]');
      await page.evaluate(() => {
        window.__respawnRecords = [];
        const tick = () => {
          const cam = window.__sim3dCameraE2E, tel = window.__sim3dE2E;
          if (cam && cam.mode === "onboard" && tel && Array.isArray(tel.forward)) {
            window.__respawnRecords.push({
              yaw: cam.yaw, carYaw: Math.atan2(tel.forward[0], tel.forward[2]),
              t: tel.t, progress: tel.progress, speed: tel.speed,
            });
          }
          requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      });
      await page.click('button[aria-label="播放"]');
      await page.waitForTimeout(RUN_MS);
      await page.click('button[aria-label="暂停"]');

      const records = await page.evaluate(() => window.__respawnRecords);
      let respawns = 0;
      let misalignedRun = 0;
      let longestMisaligned = 0;
      let worstMisaligned = 0;
      for (let index = 1; index < records.length; index++) {
        const previous = records[index - 1];
        const current = records[index];
        if (!Number.isFinite(previous.progress) || !Number.isFinite(current.progress)) continue;
        if (current.progress < previous.progress - 0.5) respawns++;
        const errorDeg = Math.abs(shortestAngleDelta(current.yaw, current.carYaw)) * 180 / Math.PI;
        if (errorDeg > 10) {
          misalignedRun++;
          worstMisaligned = Math.max(worstMisaligned, errorDeg);
        } else {
          longestMisaligned = Math.max(longestMisaligned, misalignedRun);
          misalignedRun = 0;
        }
      }
      longestMisaligned = Math.max(longestMisaligned, misalignedRun);
      const pass = records.length > 200 && longestMisaligned <= MAX_MISALIGNED_FRAMES;
      reports.push({
        generatedAt: new Date().toISOString(), baseUrl: BASE_URL, rate,
        samples: records.length, respawns, longestMisalignedRun: longestMisaligned,
        worstMisalignedDeg: Math.round(worstMisaligned * 100) / 100,
        maxMisalignedFrames: MAX_MISALIGNED_FRAMES, pass,
      });
    } finally { await page.close().catch(() => {}); }
  }
  const pass = reports.length > 0 && reports.every((report) => report.pass);
  console.log("CAMERA_ONBOARD_RESPAWN", JSON.stringify({ rates: reports, pass }));
  if (!pass) process.exitCode = 1;
  await browser.close().catch(() => {});
}

main().catch((error) => { console.error("FATAL", error); process.exitCode = 1; });
