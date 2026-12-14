/**
 * Real-browser regression for rate-dependent chase-camera heading lag.
 * The follow view intentionally trails the car, but that lag must be a
 * simulated-time property rather than doubling at 2x playback. Before
 * followCameraOptions scaled the response, the measured mean lag grew from
 * ~15.6 deg at 1x to ~30.7 deg at 2x. After scaling it stays near ~16-17 deg
 * at both rates. This gate locks in that invariance while also requiring the
 * faster 2x response not to introduce hard yaw snaps.
 */
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "@playwright/test");

const BASE_URL = process.env.SIM_E2E_BASE_URL ?? "http://127.0.0.1:3108";
const CHROME = process.env.CHROME_PATH ?? "C:/Program Files/Google/Chrome/Application/chrome.exe";
const RUN_MS = Number(process.env.SIM_CAMERA_FOLLOW_ALIGN_RUN_MS ?? 15000);
// A chase view is intentionally lagged; on the tuned high-speed lap the
// measured mean is ~27 deg with p95 ~49 deg. These absolute bounds catch a
// view that loses the car entirely, while the rate-ratio check below is the
// actual regression guard for the 2x doubling this gate was added for.
const MAX_MEAN_DEG = Number(process.env.SIM_CAMERA_FOLLOW_ALIGN_MAX_MEAN_DEG ?? 35);
const MAX_P95_DEG = Number(process.env.SIM_CAMERA_FOLLOW_ALIGN_MAX_P95_DEG ?? 60);
const MAX_RATE_RATIO = Number(process.env.SIM_CAMERA_FOLLOW_ALIGN_MAX_RATE_RATIO ?? 1.35);
const MAX_YAW_STEP_DEG = Number(process.env.SIM_CAMERA_FOLLOW_ALIGN_MAX_STEP_DEG ?? 10);
// The chase target intentionally lags the car by speed * 0.18s; on the tuned
// lap that is ~0.55 m at 1x. A fixed real-time lerp doubled it at 2x, so lock
// the same rate-invariance for spatial lag as for yaw lag.
// On the tuned 15 m/s lap the chase target lags ~0.92 m with rate-scaled
// smoothing (the absolute value depends on speed and the intentional 0.18s
// look-ahead); the regression guard is the 1x/2x ratio, not this ceiling.
const MAX_TARGET_LAG_M = Number(process.env.SIM_CAMERA_FOLLOW_ALIGN_MAX_TARGET_LAG_M ?? 1.2);
const MAX_TARGET_LAG_RATIO = Number(process.env.SIM_CAMERA_FOLLOW_ALIGN_MAX_TARGET_LAG_RATIO ?? 1.35);
const RATES = (process.env.SIM_CAMERA_FOLLOW_ALIGN_RATES ?? "0.5,1,2").split(",").map(Number).filter((rate) => rate === 0.5 || rate === 1 || rate === 2);

function shortestAngleDelta(from, to) {
  let delta = (to - from) % (Math.PI * 2);
  if (delta > Math.PI) delta -= Math.PI * 2;
  if (delta < -Math.PI) delta += Math.PI * 2;
  return delta;
}

function percentile(values, fraction) {
  if (!values.length) return Infinity;
  const sorted = [...values].sort((left, right) => left - right);
  return sorted[Math.floor((sorted.length - 1) * fraction)];
}

async function clickExact(page, label) {
  await page.getByRole("button", { name: label, exact: true }).click();
}

async function main() {
  const browser = await chromium.launch({ headless: true, executablePath: CHROME });
  const reports = [];
  try {
    for (const rate of RATES) {
      const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
      try {
        await page.goto(`${BASE_URL}/simulator?followAlign=${Date.now()}`, { waitUntil: "domcontentloaded", timeout: 60000 });
        await page.waitForFunction(() => window.__sim3dE2E?.telemetryVersion === 2, undefined, { timeout: 30000 });
        await clickExact(page, "跟随");
        await clickExact(page, rate === 2 ? "2×" : rate === 0.5 ? "0.5×" : "1×");
        await page.locator('button[aria-label="调校参数"]').click();
        const sliders = page.locator('input[type="range"]');
        await sliders.nth(0).fill("15");
        await sliders.nth(1).fill("8");
        await page.locator('button[aria-label="调校参数"]').click();
        await page.evaluate(() => {
          window.__followAlignRecords = [];
          const tick = () => {
            const cam = window.__sim3dCameraE2E;
            const tel = window.__sim3dE2E;
            if (cam && cam.mode === "follow" && Number.isFinite(cam.yaw) &&
                tel && Number.isFinite(tel.yaw) && Number.isFinite(tel.t) &&
                Array.isArray(cam.target) && Number.isFinite(tel.x) && Number.isFinite(tel.y) && Number.isFinite(tel.z)) {
              window.__followAlignRecords.push({
                ms: cam.t,
                carYaw: tel.yaw,
                yaw: cam.yaw,
                targetLag: Math.hypot(tel.x - cam.target[0], tel.y - cam.target[1], tel.z - cam.target[2]),
                t: tel.t,
                speed: tel.speed,
                progress: tel.progress,
              });
            }
            requestAnimationFrame(tick);
          };
          requestAnimationFrame(tick);
        });
        await page.click('button[aria-label="播放"]');
        await page.waitForTimeout(RUN_MS);
        await page.click('button[aria-label="暂停"]');

        const records = await page.evaluate(() => window.__followAlignRecords);
        const errors = [];
        let maxYawStep = 0;
        const targetLags = [];
        for (let index = 1; index < records.length; index++) {
          const previous = records[index - 1];
          const current = records[index];
          if (!Number.isFinite(current.t) || current.t <= previous.t + 1e-6) continue;
          if (Number.isFinite(current.progress) && Number.isFinite(previous.progress) &&
              current.progress < previous.progress - 0.5) continue;
          errors.push(Math.abs(shortestAngleDelta(current.carYaw, current.yaw)) * 180 / Math.PI);
          maxYawStep = Math.max(maxYawStep,
            Math.abs(shortestAngleDelta(previous.yaw, current.yaw)) * 180 / Math.PI);
          if ((current.speed ?? 0) > 3 && Number.isFinite(current.targetLag)) targetLags.push(current.targetLag);
        }
        const meanError = errors.length ? errors.reduce((sum, value) => sum + value, 0) / errors.length : Infinity;
        const meanTargetLag = targetLags.length ? targetLags.reduce((sum, value) => sum + value, 0) / targetLags.length : Infinity;
        const startProgress = records[0]?.progress ?? 0;
        const endProgress = records.at(-1)?.progress ?? 0;
        const advanced = endProgress - startProgress;
        const maxSpeed = Math.max(0, ...records.map((record) => record.speed ?? 0));
        reports.push({
          generatedAt: new Date().toISOString(),
          baseUrl: BASE_URL,
          rate,
          samples: records.length,
          advancedM: Math.round(advanced * 100) / 100,
          maxSpeed: Math.round(maxSpeed * 100) / 100,
          meanErrorDeg: Math.round(meanError * 100) / 100,
          p95ErrorDeg: Math.round(percentile(errors, 0.95) * 100) / 100,
          meanTargetLagM: Math.round(meanTargetLag * 1000) / 1000,
          maxYawStepDeg: Math.round(maxYawStep * 100) / 100,
          maxMeanDeg: MAX_MEAN_DEG,
          maxP95Deg: MAX_P95_DEG,
          maxYawStepLimitDeg: MAX_YAW_STEP_DEG,
          // A parked car has ~0 yaw error and would pass trivially; require a
          // real fast lap so the alignment numbers mean something.
          pass: records.length > 200 && advanced > 30 && maxSpeed > 6 && meanError <= MAX_MEAN_DEG &&
            percentile(errors, 0.95) <= MAX_P95_DEG && maxYawStep <= MAX_YAW_STEP_DEG &&
            meanTargetLag <= MAX_TARGET_LAG_M,
        });
      } finally { await page.close().catch(() => {}); }
    }
    const byRate = new Map(reports.map((report) => [report.rate, report]));
    let rateInvariant = true;
    if (byRate.has(1)) {
      const base = byRate.get(1);
      // Two-sided: both a lagging 2x and an over-responsive 0.5x fail. Lag
      // around the 1x baseline must stay within the ratio band in either
      // direction for yaw error and spatial target lag.
      rateInvariant = [...byRate.entries()].every(([rate, report]) => {
        const yawRatio = report.meanErrorDeg / Math.max(1e-6, base.meanErrorDeg);
        const p95Ratio = report.p95ErrorDeg / Math.max(1e-6, base.p95ErrorDeg);
        const lagRatio = report.meanTargetLagM / Math.max(1e-6, base.meanTargetLagM);
        return rate === 1 || (yawRatio >= 1 / MAX_RATE_RATIO && yawRatio <= MAX_RATE_RATIO &&
          p95Ratio >= 1 / MAX_RATE_RATIO && p95Ratio <= MAX_RATE_RATIO &&
          lagRatio >= 1 / MAX_TARGET_LAG_RATIO && lagRatio <= MAX_TARGET_LAG_RATIO);
      });
    }
    for (const report of reports) report.rateInvariant = rateInvariant;
    const pass = reports.length > 0 && reports.every((report) => report.pass) && rateInvariant;
    console.log("CAMERA_FOLLOW_ALIGNMENT", JSON.stringify({ reports, maxRateRatio: MAX_RATE_RATIO, pass }));
    if (!pass) process.exitCode = 1;
  } finally {
    await browser.close().catch(() => {});
  }
}

main().catch((error) => { console.error(error); process.exit(1); });
