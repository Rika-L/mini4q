/**
 * Real-browser regression for sustained onboard (first-person) heading lag.
 * With a 0.08s smoothing constant plus speed-scaled lag, the view trailed the
 * car nose by ~18 deg (mean 10 deg) through a sustained 3 rad/s corner: the
 * view pointed noticeably to the side of the direction of travel. A first-
 * person camera must stay locked to the nose, so this gate drives a fast lap
 * and requires both the mean and worst-case view-vs-car heading error to stay
 * small while actively cornering. Mode switches and lane/reset transitions
 * are owned by the other camera gates and are not the target here.
 */
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "@playwright/test");

const BASE_URL = process.env.SIM_E2E_BASE_URL ?? "http://127.0.0.1:3108";
const CHROME = process.env.CHROME_PATH ?? "C:/Program Files/Google/Chrome/Application/chrome.exe";
const RUN_MS = Number(process.env.SIM_CAMERA_ONBOARD_ALIGN_RUN_MS ?? 20000);
const MAX_MEAN_DEG = Number(process.env.SIM_CAMERA_ONBOARD_ALIGN_MAX_MEAN_DEG ?? 6);
const MAX_WORST_DEG = Number(process.env.SIM_CAMERA_ONBOARD_ALIGN_MAX_WORST_DEG ?? 8);
const RATES = (process.env.SIM_CAMERA_ONBOARD_ALIGN_RATES ?? "0.5,1,2").split(",").map(Number).filter((rate) => rate === 0.5 || rate === 1 || rate === 2);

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
  const reports = [];
  try {
    for (const rate of RATES) {
      const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
      try {
        await page.goto(`${BASE_URL}/simulator?alignGate=${Date.now()}`, { waitUntil: "domcontentloaded", timeout: 60000 });
        await page.waitForFunction(() => window.__sim3dE2E?.telemetryVersion === 2, undefined, { timeout: 30000 });
        await clickButton(page, "小车视角");
        await clickButton(page, rate === 2 ? "2×" : rate === 0.5 ? "0.5×" : "1×");
        await page.locator('button[aria-label="调校参数"]').click();
        const sliders = page.locator('input[type="range"]');
        await sliders.nth(0).fill("15");
        await sliders.nth(1).fill("8");
        await page.locator('button[aria-label="调校参数"]').click();
        await page.evaluate(() => {
          window.__alignRecords = [];
          const tick = () => {
            const cam = window.__sim3dCameraE2E, tel = window.__sim3dE2E;
            if (cam && cam.mode === "onboard" && tel && Array.isArray(tel.forward)) {
              window.__alignRecords.push({
                yaw: cam.yaw, carYaw: Math.atan2(tel.forward[0], tel.forward[2]),
                t: tel.t, speed: tel.speed, progress: tel.progress,
              });
            }
            requestAnimationFrame(tick);
          };
          requestAnimationFrame(tick);
        });
        await page.click('button[aria-label="播放"]');
        await page.waitForTimeout(RUN_MS);
        await page.click('button[aria-label="暂停"]');

        const records = await page.evaluate(() => window.__alignRecords);
        let sumCornerError = 0;
        let cornerSamples = 0;
        let worstCornerError = 0;
        for (let index = 1; index < records.length; index++) {
          const current = records[index];
          const previous = records[index - 1];
          if (!Number.isFinite(current.t) || current.t <= previous.t) continue;
          if (Number.isFinite(current.progress) && current.progress < previous.progress - 0.5) continue;
          const carYawRate = Math.abs(shortestAngleDelta(previous.carYaw, current.carYaw)) / (current.t - previous.t);
          if (carYawRate <= 0.5 || (current.speed ?? 0) <= 3) continue;
          const errorDeg = Math.abs(shortestAngleDelta(current.yaw, current.carYaw)) * 180 / Math.PI;
          sumCornerError += errorDeg;
          cornerSamples++;
          worstCornerError = Math.max(worstCornerError, errorDeg);
        }
        const meanCornerError = cornerSamples > 0 ? sumCornerError / cornerSamples : Infinity;
        const pass = cornerSamples > 200 && meanCornerError <= MAX_MEAN_DEG && worstCornerError <= MAX_WORST_DEG;
        reports.push({
          generatedAt: new Date().toISOString(),
          baseUrl: BASE_URL,
          rate,
          samples: records.length,
          cornerSamples,
          meanCornerErrorDeg: Math.round(meanCornerError * 100) / 100,
          worstCornerErrorDeg: Math.round(worstCornerError * 100) / 100,
          maxMeanDeg: MAX_MEAN_DEG,
          maxWorstDeg: MAX_WORST_DEG,
          pass,
        });
      } finally { await page.close().catch(() => {}); }
    }
    const pass = reports.length > 0 && reports.every((report) => report.pass);
    console.log("CAMERA_ONBOARD_ALIGNMENT", JSON.stringify({ rates: reports, pass }));
    if (!pass) process.exitCode = 1;
  } finally {
    await browser.close().catch(() => {});
  }
}

main().catch((error) => { console.error("FATAL", error); process.exitCode = 1; });
