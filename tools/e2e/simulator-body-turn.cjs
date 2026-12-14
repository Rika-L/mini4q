/**
 * Real-browser regression for chassis turning stability across every
 * supported playback rate. The 111 gate covers body yaw at 1x only; at 0.5x
 * and 2x the physics advances less/more simulated time per rendered frame, so
 * a rate-dependent steering or friction regression could hide there. This
 * gate drives fast laps at all three rates and requires every non-respawn
 * frame's body yaw step to stay proportional to the playback rate.
 */
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "@playwright/test");

const BASE_URL = process.env.SIM_E2E_BASE_URL ?? "http://127.0.0.1:3108";
const CHROME = process.env.CHROME_PATH ?? "C:/Program Files/Google/Chrome/Application/chrome.exe";
const RUN_MS = Number(process.env.SIM_BODY_TURN_RUN_MS ?? 15000);
const MAX_STEP_DEG_PER_RATE = Number(process.env.SIM_BODY_TURN_MAX_DEG_PER_RATE ?? 5);
const RATES = (process.env.SIM_BODY_TURN_RATES ?? "0.5,1,2").split(",").map(Number).filter((rate) => rate === 0.5 || rate === 1 || rate === 2);
const HIGH_TUNING = process.env.SIM_BODY_TURN_HIGH_TUNING === "1";

function shortestAngleDelta(from, to) {
  let delta = (to - from) % (Math.PI * 2);
  if (delta > Math.PI) delta -= Math.PI * 2;
  if (delta < -Math.PI) delta += Math.PI * 2;
  return delta;
}

async function clickExact(page, label) {
  for (const button of await page.$$("button")) {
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
  const reports = [];
  try {
    await page.goto(`${BASE_URL}/simulator?bodyTurn=${Date.now()}`, { waitUntil: "domcontentloaded", timeout: 60000 });
    await page.waitForFunction(() => window.__sim3dE2E?.telemetryVersion === 2, undefined, { timeout: 30000 });
    if (HIGH_TUNING) {
      // Fast mini car: highest UI-reachable top speed and motor force, default
      // grip/assist. Same tuning the lightning gate uses to exercise fast laps.
      await page.locator('button[aria-label="调校参数"]').click();
      const sliders = page.locator('input[type="range"]');
      await sliders.nth(0).fill("15");
      await sliders.nth(1).fill("8");
      await page.locator('button[aria-label="调校参数"]').click();
    }
    for (const rate of RATES) {
      await clickExact(page, rate === 2 ? "2×" : rate === 0.5 ? "0.5×" : "1×");
      await page.evaluate(() => {
        window.__bodyTurnRecords = [];
        const tick = () => {
          const tel = window.__sim3dE2E;
          if (tel && Array.isArray(tel.forward)) {
            window.__bodyTurnRecords.push({ t: tel.t, forward: tel.forward, speed: tel.speed, progress: tel.progress });
          }
          requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      });
      await page.click('button[aria-label="播放"]');
      await page.waitForTimeout(RUN_MS);
      await page.click('button[aria-label="暂停"]');
      const records = await page.evaluate(() => window.__bodyTurnRecords);
      let maxStep = 0;
      let respawns = 0;
      let longestStall = 0;
      let stall = 0;
      const bigSteps = [];
      for (let index = 1; index < records.length; index++) {
        const previous = records[index - 1];
        const current = records[index];
        if (!Number.isFinite(current.t) || current.t <= previous.t + 1e-6) continue;
        if (Number.isFinite(current.progress) && Number.isFinite(previous.progress) && current.progress < previous.progress - 0.5) {
          respawns++;
          stall = 0;
          continue;
        }
        const previousYaw = Math.atan2(previous.forward[0], previous.forward[2]);
        const currentYaw = Math.atan2(current.forward[0], current.forward[2]);
        const stepDeg = Math.abs(shortestAngleDelta(previousYaw, currentYaw)) * 180 / Math.PI;
        maxStep = Math.max(maxStep, stepDeg);
        if (stepDeg > MAX_STEP_DEG_PER_RATE * rate) {
          bigSteps.push({ index, stepDeg: Math.round(stepDeg * 100) / 100, t: current.t });
        }
        if (current.speed < 0.15) {
          stall++;
          longestStall = Math.max(longestStall, stall);
        } else {
          stall = 0;
        }
      }
      const limit = MAX_STEP_DEG_PER_RATE * rate;
      const endProgress = records.at(-1)?.progress ?? 0;
      reports.push({
        rate,
        highTuning: HIGH_TUNING,
        samples: records.length,
        limitDeg: limit,
        maxYawStep: Math.round(maxStep * 100) / 100,
        respawns,
        longestStall,
        endProgress: Math.round(endProgress * 100) / 100,
        bigSteps: bigSteps.slice(0, 10),
        pass: records.length > 200 && bigSteps.length === 0 && longestStall < 30 && endProgress > 10,
      });
      await page.click('button[aria-label="重置"]');
      await page.waitForFunction(() => (window.__sim3dE2E?.t ?? 0) < 0.2, undefined, { timeout: 15000 });
    }
    const pass = reports.length > 0 && reports.every((report) => report.pass);
    console.log('BODY_TURN', JSON.stringify({ generatedAt: new Date().toISOString(), baseUrl: BASE_URL, maxStepDegPerRate: MAX_STEP_DEG_PER_RATE, highTuning: HIGH_TUNING, rates: reports, pass }));
    if (!pass) process.exitCode = 1;
  } finally {
    await browser.close().catch(() => {});
  }
}

main().catch((error) => { console.error(error); process.exit(1); });
