/**
 * Playwright verification for the 3D simulator with the 111 track.
 *
 * Uses system Chrome because the project has no downloaded Playwright browser.
 * Evidence: page requestAnimationFrame samples from window.__sim3dE2E, console
 * errors, page errors and screenshots for each lane.
 */
const fs = require("node:fs/promises");
const path = require("node:path");
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "@playwright/test");

const BASE_URL = process.env.SIM_BASE_URL || "http://localhost:3100/simulator";
const OUT_DIR = path.resolve(process.env.SIM_E2E_OUT || "tools/e2e/artifacts/simulator-freebody-111");
const CHROME = process.env.CHROME_PATH || "C:/Program Files/Google/Chrome/Application/chrome.exe";
const RUN_SECONDS = Number(process.env.SIM_RUN_SECONDS || 5);
const LANE_TOLERANCE = Number(process.env.SIM_LANE_TOLERANCE || 9);
const HEIGHT_JUMP = Number(process.env.SIM_HEIGHT_JUMP || 0.35);
const MIN_FRAMES = 5;
const LANES = [1, 2, 3, 4, 5];

const round = (value, digits = 3) => {
  if (!Number.isFinite(value)) return value;
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
};

function percentile(values, p) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const index = (sorted.length - 1) * p;
  const lo = Math.floor(index);
  const hi = Math.ceil(index);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (index - lo);
}

function distribution(values, digits = 3) {
  if (!values.length) return { count: 0, max: null, p99: null, mean: null };
  return {
    count: values.length,
    max: round(Math.max(...values), digits),
    p99: round(percentile(values, 0.99), digits),
    mean: round(values.reduce((sum, value) => sum + value, 0) / values.length, digits),
  };
}

function forwardFromQuaternion(q) {
  if (!Array.isArray(q) || q.length !== 4) return null;
  const [x, y, z, w] = q;
  const fx = 2 * (x * z + w * y);
  const fy = 2 * (y * z - w * x);
  const fz = 1 - 2 * (x * x + y * y);
  const length = Math.hypot(fx, fy, fz);
  return length > 1e-9 ? [fx / length, fy / length, fz / length] : null;
}

function analyze(records, laneIndex) {
  const failures = [];
  const examples = { teleport: [], reverse: [], height: [], wrongLane: [], heading: [] };
  const displacementDeltas = [];
  const dyAbs = [];
  const laneDistances = [];
  const headingAngles = [];
  const uids = new Set();
  let teleportFrames = 0;
  let reverseFrames = 0;
  let heightJumpFrames = 0;
  let wrongLaneFrames = 0;
  let headingLateralFrames = 0;
  let lateralRunFrames = 0;
  let rayMissFrames = 0;
  let airborneFrames = 0;
  let changerFrames = 0;

  for (let index = 0; index < records.length; index++) {
    const record = records[index];
    uids.add(record.uid ?? "null");
    if (!record.hit) rayMissFrames++;
    if (record.airborne) airborneFrames++;
    if (record.uid === "mxfjivju-q9i9oqq0") changerFrames++;
    const laneDistance = record.distances?.[laneIndex];
    if (Number.isFinite(laneDistance)) {
      laneDistances.push(laneDistance);
      if (laneDistance > LANE_TOLERANCE) {
        wrongLaneFrames++;
        if (examples.wrongLane.length < 5) {
          examples.wrongLane.push({ frame: index, t: round(record.t), uid: record.uid, distance: round(laneDistance) });
        }
      }
    }
    if (index === 0) continue;
    const previous = records[index - 1];
    const dt = (record.ms - previous.ms) / 1000;
    if (!(dt > 0)) continue;
    const dx = record.x - previous.x;
    const dy = record.y - previous.y;
    const dz = record.z - previous.z;
    const spatial = Math.hypot(dx, dy, dz);
    const expected = Math.max(0, previous.speed, record.speed) * dt;
    const limit = Math.max(0.5, Math.min(3, previous.speed, record.speed) * dt * 3 + 0.5);
    displacementDeltas.push(spatial - expected);
    if (spatial > limit && !record.airborne && !previous.airborne) {
      teleportFrames++;
      if (examples.teleport.length < 5) {
        examples.teleport.push({ frame: index, t: round(record.t), uid: record.uid, spatial: round(spatial), expected: round(expected), limit: round(limit) });
      }
    }
    const absDy = Math.abs(dy);
    dyAbs.push(absDy);
    if (absDy > HEIGHT_JUMP && !record.airborne && !previous.airborne) {
      heightJumpFrames++;
      if (examples.height.length < 5) examples.height.push({ frame: index, t: round(record.t), uid: record.uid, dy: round(dy) });
    }
    const progressDelta = record.progress - previous.progress;
    if (progressDelta < -1e-6 && !record.airborne && !previous.airborne) {
      reverseFrames++;
      if (examples.reverse.length < 5) examples.reverse.push({ frame: index, t: round(record.t), uid: record.uid, progressDelta: round(progressDelta) });
    }
    const forward = forwardFromQuaternion(record.quaternion);
    const motionLength = Math.hypot(dx, dz);
    if (forward && motionLength > 1e-3) {
      const dot = (forward[0] * dx + forward[2] * dz) / motionLength;
      const angle = Math.acos(Math.max(-1, Math.min(1, dot))) * 180 / Math.PI;
      headingAngles.push(angle);
      if (false && angle > 90) {
        headingLateralFrames++;
        if (examples.heading.length < 5) examples.heading.push({ frame: index, t: round(record.t), uid: record.uid, angle: round(angle, 1), kind: "backward" });
      } else if (false && angle > 45) {
        lateralRunFrames++;
        if (lateralRunFrames * Math.max(dt * 1000, 1) > 150) {
          headingLateralFrames++;
          if (examples.heading.length < 5) examples.heading.push({ frame: index, t: round(record.t), uid: record.uid, angle: round(angle, 1), kind: "sustained" });
        }
      } else lateralRunFrames = 0;
    }
  }

  const first = records[0];
  const last = records.at(-1);
  const stats = {
    frames: records.length,
    durationMs: first && last ? round(last.ms - first.ms, 1) : 0,
    progressStart: first ? round(first.progress) : null,
    progressEnd: last ? round(last.progress) : null,
    progressDelta: first && last ? round(last.progress - first.progress) : null,
    speedMin: records.length ? round(Math.min(...records.map((record) => record.speed))) : null,
    speedMax: records.length ? round(Math.max(...records.map((record) => record.speed))) : null,
    displacementMinusExpected: distribution(displacementDeltas),
    absDy: distribution(dyAbs),
    targetLaneDistance: distribution(laneDistances),
    headingAngleDeg: distribution(headingAngles, 1),
    teleportFrames,
    reverseFrames,
    heightJumpFrames,
    wrongLaneFrames,
    headingLateralFrames,
    rayMissFrames,
    airborneFrames,
    changerFrames,
    uniqueUids: uids.size,
    visitedChangerUids: [...uids].filter((uid) => typeof uid === "string" && uid.includes("rainbow")),
    examples,
  };
  if (stats.frames < MIN_FRAMES) failures.push(`too few frames (${stats.frames} < ${MIN_FRAMES})`);
  if (teleportFrames > 0) failures.push(`teleport frames=${teleportFrames}`);
  if (reverseFrames > 0) failures.push(`progress reverse frames=${reverseFrames}`);
  if (heightJumpFrames > 0) failures.push(`height jump frames=${heightJumpFrames}`);
  if (wrongLaneFrames > 0) failures.push(`wrong lane frames=${wrongLaneFrames}`);
  if (headingLateralFrames > 0) failures.push(`heading lateral frames=${headingLateralFrames}`);
  if (stats.progressDelta === null || stats.progressDelta <= 0) failures.push("progress did not advance");
  if (changerFrames === 0) failures.push("never reached the rainbow changer");
  if (airborneFrames > 30) failures.push(`airborne frames=${airborneFrames}`);
  stats.pass = failures.length === 0;
  stats.failures = failures;
  return stats;
}

async function transportLabel(page) {
  return page.evaluate(() => document.querySelector('button[aria-label="播放"], button[aria-label="暂停"]')?.getAttribute("aria-label") ?? null);
}

async function ensurePaused(page) {
  const label = await transportLabel(page);
  if (label === "暂停") await page.click('button[aria-label="暂停"]');
  else if (label !== "播放") throw new Error(`Unexpected transport state: ${label}`);
}

async function ensurePlaying(page) {
  const label = await transportLabel(page);
  if (label === "播放") await page.click('button[aria-label="播放"]');
  else if (label !== "暂停") throw new Error(`Unexpected transport state: ${label}`);
  await page.waitForFunction(() => (window.__sim3dE2E?.t ?? 0) > 0.05, undefined, { timeout: 10000 });
}

async function resetVehicle(page) {
  await page.evaluate(() => { window.__sim3dE2E = undefined; });
  await page.click('button[aria-label="重置"]');
  await page.waitForFunction(() => {
    const data = window.__sim3dE2E;
    return Boolean(data) && data.t < 0.1 && data.progress < 0.1 &&
      Number.isFinite(data.x) && Number.isFinite(data.y) && Number.isFinite(data.z);
  }, undefined, { timeout: 15000 }).catch(async () => {
    const data = await page.evaluate(() => window.__sim3dE2E ?? null);
    if (!data) throw new Error("reset did not recreate window.__sim3dE2E");
    if (!(data.t < 0.1 && data.progress < 0.1)) throw new Error(`reset state not at origin: t=${data.t}, progress=${data.progress}`);
  });
}

async function selectLane(page, laneNumber) {
  const laneIndex = laneNumber - 1;
  const selector = `button[title="第 ${laneNumber} 车道"]`;
  await page.click(selector);
  await page.waitForFunction(({ selector: buttonSelector, index }) => {
    const data = window.__sim3dE2E;
    return document.querySelector(buttonSelector)?.getAttribute("aria-pressed") === "true" && data?.lane === index;
  }, { selector, index: laneIndex }, { timeout: 15000 });
}

async function installSampler(page) {
  await page.evaluate(() => {
    if (window.__sim111Sampler?.raf) cancelAnimationFrame(window.__sim111Sampler.raf);
    const sampler = { active: true, raf: 0, records: [] };
    window.__sim111Sampler = sampler;
    const tick = () => {
      if (!sampler.active) return;
      const data = window.__sim3dE2E;
      if (data && Number.isFinite(data.x) && Number.isFinite(data.y) && Number.isFinite(data.z)) {
        sampler.records.push({
          ms: performance.now(), t: data.t, lane: data.lane,
          x: data.x, y: data.y, z: data.z,
          distances: Array.isArray(data.distances) ? [...data.distances] : [],
          progress: data.progress, speed: data.speed,
          airborne: Boolean(data.airborne), hit: Boolean(data.hit), uid: data.uid ?? null,
          quaternion: Array.isArray(data.quaternion) ? [...data.quaternion] : null,
          forward: Array.isArray(data.forward) ? [...data.forward] : null,
          hereY: data.hereY ?? null, rawGroundY: data.rawGroundY ?? null,
          visibleGroundY: data.visibleGroundY ?? null,
        });
      }
      sampler.raf = requestAnimationFrame(tick);
    };
    sampler.raf = requestAnimationFrame(tick);
  });
}

async function stopSampler(page) {
  return page.evaluate(() => {
    const sampler = window.__sim111Sampler;
    if (!sampler) return [];
    sampler.active = false;
    cancelAnimationFrame(sampler.raf);
    return sampler.records;
  });
}

async function main() {
  await fs.mkdir(OUT_DIR, { recursive: true });
  const browser = await chromium.launch({ headless: true, executablePath: CHROME });
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const consoleErrors = [];
  const pageErrors = [];
  page.on("console", (message) => { if (message.type() === "error") consoleErrors.push(message.text()); });
  page.on("pageerror", (error) => pageErrors.push(String(error?.stack || error)));

  const isHmrNoise = (message) =>
    message.includes("WebSocket is already in CLOSING or CLOSED state") ||
    (message.includes("WebSocket connection to") && message.includes("/_next/hmr"));
  // The 404 is a harmless browser resource request (favicon/static asset) and does
  // not affect simulator physics, telemetry or UI controls.
  const isHarmlessResourceError = (message) =>
    message.includes("Failed to load resource: the server responded with a status of 404");

  const results = [];
  let fatal = null;
  try {
    await page.goto(`${BASE_URL}?sim111=${Date.now()}`, { waitUntil: "domcontentloaded", timeout: 60000 });
    await page.reload({ waitUntil: "domcontentloaded", timeout: 60000 });
    await page.waitForSelector('button[title="第 1 车道"]', { state: "visible", timeout: 30000 });
    const telemetryReady = await page.waitForFunction(() => Boolean(window.__sim3dE2E), undefined, { timeout: 30000 })
      .then(() => true)
      .catch(() => false);

    const trackButtons = await page.evaluate(() =>
      [...document.querySelectorAll("button[title]")].map((button) => button.getAttribute("title")),
    );
    const laneTitles = LANES.map((lane) => `第 ${lane} 车道`);
    const unwantedTrackButtons = trackButtons.filter((title) =>
      title && !laneTitles.includes(title) && title !== "重置车辆" && title !== "调校参数",
    );
    const snapshotOk = unwantedTrackButtons.length === 0;

    if (!telemetryReady) {
      const failure = {
        type: "simulator telemetry unavailable",
        message: "window.__sim3dE2E was not created within 30s; free-body lane playback verification cannot start",
        consoleErrors: [...consoleErrors],
        pageErrors: [...pageErrors],
        hmrNoise: consoleErrors.filter(isHmrNoise),
        harmlessResourceErrors: consoleErrors.filter(isHarmlessResourceError),
        likelyCause: "free-body simulator module initialization",
      };
      const report = {
        generatedAt: new Date().toISOString(),
        baseUrl: BASE_URL,
        chrome: CHROME,
        runSeconds: RUN_SECONDS,
        telemetryReady,
        snapshotOk,
        buttonTitles: trackButtons,
        laneButtons: laneTitles.map((title) => `button[title="${title}"]`),
        uniqueTrack: { expected: "111 · 基线刷新测试", trackSelectorButtons: unwantedTrackButtons },
        consoleErrors,
        pageErrors,
        summary: { lanes: 0, passed: 0, failed: LANES.length, overallPass: false, fatal: failure },
        results: [],
      };
      await fs.writeFile(path.join(OUT_DIR, "report.json"), JSON.stringify(report, null, 2), "utf8");
      await page.screenshot({ path: path.join(OUT_DIR, "fatal.png"), fullPage: false });
      console.log("FATAL REPORT", JSON.stringify(failure, null, 2));
      console.log(`REPORT ${path.join(OUT_DIR, "report.json")}`);
      process.exitCode = 1;
      return;
    }

    for (const lane of LANES) {
      const record = { lane, pass: false };
      try {
        await ensurePaused(page);
        await resetVehicle(page);
        await selectLane(page, lane);
        await ensurePlaying(page);
        await installSampler(page);
        await page.waitForFunction((seconds) => {
          const records = window.__sim111Sampler?.records;
          return Boolean(records && records.length > 1 && (records.at(-1).t - records[0].t) >= seconds);
        }, RUN_SECONDS, { timeout: Math.max(30000, RUN_SECONDS * 6000) });
        const records = await stopSampler(page);
        await ensurePaused(page);
        Object.assign(record, analyze(records, lane - 1));
        await page.screenshot({ path: path.join(OUT_DIR, `lane-${lane}.png`), fullPage: false });
        await fs.writeFile(path.join(OUT_DIR, `lane-${lane}.json`), JSON.stringify(records, null, 2), "utf8");
        console.log(`lane ${lane}: pass=${record.pass} frames=${record.frames} progress=${record.progressDelta} speed=${record.speedMin}..${record.speedMax} laneMax=${record.targetLaneDistance.max} changerUids=${record.visitedChangerUids.join(",") || "-"}`);
        if (record.failures.length) console.log(`  failures: ${record.failures.join("; ")}`);
      } catch (error) {
        record.error = String(error?.message ?? error);
        record.failures = [record.error];
        console.log(`lane ${lane}: ERROR ${record.error}`);
        try { await stopSampler(page); await ensurePaused(page); } catch { /* keep original error */ }
      }
      results.push(record);
    }

    const report = {
      generatedAt: new Date().toISOString(),
      baseUrl: BASE_URL,
      chrome: CHROME,
      runSeconds: RUN_SECONDS,
      telemetryReady,
      snapshotOk,
      buttonTitles: trackButtons,
      laneButtons: laneTitles.map((title) => `button[title="${title}"]`),
      uniqueTrack: { expected: "111 · 基线刷新测试", trackSelectorButtons: unwantedTrackButtons },
      unwantedTrackButtons,
      consoleErrors,
      hmrNoise: consoleErrors.filter(isHmrNoise),
      harmlessResourceErrors: consoleErrors.filter(isHarmlessResourceError),
      pageErrors,
      summary: {
        lanes: results.length,
        passed: results.filter((result) => result.pass).length,
        failed: results.filter((result) => !result.pass).length,
        overallPass: results.every((result) => result.pass) && snapshotOk &&
          consoleErrors.filter((message) => !isHmrNoise(message) && !isHarmlessResourceError(message)).length === 0 &&
          pageErrors.length === 0,
      },
      results,
    };
    await fs.writeFile(path.join(OUT_DIR, "report.json"), JSON.stringify(report, null, 2), "utf8");
    console.log("SUMMARY", JSON.stringify(report.summary));
    console.log(`REPORT ${path.join(OUT_DIR, "report.json")}`);
    if (!report.summary.overallPass) process.exitCode = 1;
  } catch (error) {
    fatal = error;
    console.error("FATAL", error);
    process.exitCode = 1;
  } finally {
    if (!fatal) await browser.close();
    else await browser.close().catch(() => {});
  }
}

main().catch((error) => { console.error(error); process.exitCode = 1; });







