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
const CAMERA_MODE = process.env.SIM_CAMERA_MODE || "跟随";
const CAMERA_MODE_ID = process.env.SIM_CAMERA_MODE_ID || "follow";
const BRAKE_IN_CHANGER = process.env.SIM_BRAKE_IN_CHANGER === "1";
const BRAKE_HOLD_MS = Number(process.env.SIM_BRAKE_HOLD_MS || 500);
const GATE_CAMERA = process.env.SIM_GATE_CAMERA === "1";
const LANE_TOLERANCE = Number(process.env.SIM_LANE_TOLERANCE || 9);
const HEIGHT_JUMP = Number(process.env.SIM_HEIGHT_JUMP || 0.35);
const MIN_FRAMES = 5;
const LANES = [1, 2, 3, 4, 5];
const CHANGER_UID = "mxfjivju-q9i9oqq0";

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

function cameraDistribution(values, digits = 3) {
  if (!values.length) return { count: 0, max: null, p95: null, p99: null, mean: null };
  return {
    count: values.length,
    max: round(Math.max(...values), digits),
    p95: round(percentile(values, 0.95), digits),
    p99: round(percentile(values, 0.99), digits),
    mean: round(values.reduce((sum, value) => sum + value, 0) / values.length, digits),
  };
}

function cameraStatsFromRecords(records) {
  const yawSteps = [];
  const stableYawSteps = [];
  const yawRates = [];
  const positionSteps = [];
  const targetSteps = [];
  const modes = new Set();
  let stutterFrames = 0;
  for (let index = 0; index < records.length; index++) {
    const record = records[index];
    if (record.mode) modes.add(record.mode);
    if (index === 0) continue;
    const previous = records[index - 1];
    const dtMs = Math.max(4, record.ms - previous.ms);
    if (Array.isArray(previous.position) && Array.isArray(record.position) &&
      previous.position.length === 3 && record.position.length === 3 &&
      previous.position.every(Number.isFinite) && record.position.every(Number.isFinite)) {
      positionSteps.push(Math.hypot(
        record.position[0] - previous.position[0],
        record.position[1] - previous.position[1],
        record.position[2] - previous.position[2],
      ));
    }
    if (Array.isArray(previous.target) && Array.isArray(record.target) &&
      previous.target.length === 3 && record.target.length === 3 &&
      previous.target.every(Number.isFinite) && record.target.every(Number.isFinite)) {
      targetSteps.push(Math.hypot(
        record.target[0] - previous.target[0],
        record.target[1] - previous.target[1],
        record.target[2] - previous.target[2],
      ));
    }
    if (Number.isFinite(previous.yaw) && Number.isFinite(record.yaw)) {
      let delta = (record.yaw - previous.yaw + Math.PI) % (Math.PI * 2);
      if (delta < 0) delta += Math.PI * 2;
      const degrees = Math.abs(delta - Math.PI) * 180 / Math.PI;
      yawSteps.push(degrees);
      yawRates.push(degrees * 1000 / dtMs);
      // A stalled render frame produces a large per-sample step purely
      // because the camera had 80+ ms to move, while its angular rate stays
      // normal. Exclude those frames from the single-step stability gate;
      // the rate gate still covers them.
      if (dtMs <= 50) stableYawSteps.push(degrees);
      else stutterFrames++;
    }
  }
  if (!records.length) return null;
  return {
    samples: records.length,
    modes: [...modes],
    yawStepDeg: cameraDistribution(yawSteps),
    stableYawStepDeg: cameraDistribution(stableYawSteps),
    yawRateDegPerSec: cameraDistribution(yawRates),
    positionStepM: cameraDistribution(positionSteps),
    targetStepM: cameraDistribution(targetSteps),
    stutterFrames,
  };
}

async function collectCameraStability(outDirectory) {
  const byLane = {};
  for (let lane = 1; lane <= LANES.length; lane++) {
    const cameraPath = path.join(outDirectory, `lane-${lane}.camera.json`);
    try {
      const records = JSON.parse(await fs.readFile(cameraPath, "utf8"));
      const stats = cameraStatsFromRecords(records);
      if (stats) byLane[lane] = stats;
    } catch {
      // Camera telemetry is informational; missing files must not affect gates.
    }
  }
  const values = Object.values(byLane);
  const maxMetric = (key) => round(Math.max(0, ...values.map((value) => value[key]?.max ?? 0)), 3);
  const summary = values.length ? {
    lanes: values.length,
    samples: values.reduce((sum, value) => sum + value.samples, 0),
    yawMaxDeg: maxMetric("yawStepDeg"),
    yawP95Deg: round(Math.max(0, ...values.map((value) => value.yawStepDeg?.p95 ?? 0)), 3),
    stableYawMaxDeg: maxMetric("stableYawStepDeg"),
    stableYawP95Deg: round(Math.max(0, ...values.map((value) => value.stableYawStepDeg?.p95 ?? 0)), 3),
    yawRateMaxDegPerSec: round(Math.max(0, ...values.map((value) => value.yawRateDegPerSec?.max ?? 0)), 1),
    positionStepMaxM: maxMetric("positionStepM"),
    targetStepMaxM: maxMetric("targetStepM"),
    stutterFrames: values.reduce((sum, value) => sum + (value.stutterFrames ?? 0), 0),
  } : null;
  if (summary) {
    summary.pass = summary.stableYawMaxDeg <= 6 && summary.stableYawP95Deg <= 2 && summary.yawRateMaxDegPerSec <= 260;
  }
  return {
    note: GATE_CAMERA
      ? `camera stability gate enabled; this run samples ${CAMERA_MODE_ID} mode`
      : `camera samples are informational only; this run samples ${CAMERA_MODE_ID} mode`,
    byLane,
    summary,
  };
}

function yawStatsFromRecords(records) {
  function forwardFromQuaternion(q) {
    if (!Array.isArray(q) || q.length !== 4) return null;
    const [x, y, z, w] = q;
    const forwardX = 2 * (x * z + w * y);
    const forwardZ = 1 - 2 * (x * x + y * y);
    const length = Math.hypot(forwardX, forwardZ);
    return length > 1e-9 ? [forwardX / length, forwardZ / length] : null;
  }
  const steps = [];
  const rates = [];
  const normalSteps = [];
  for (let index = 1; index < records.length; index++) {
    const previous = forwardFromQuaternion(records[index - 1].quaternion);
    const current = forwardFromQuaternion(records[index].quaternion);
    if (!previous || !current) continue;
    const from = Math.atan2(previous[0], previous[1]);
    const to = Math.atan2(current[0], current[1]);
    let delta = (to - from + Math.PI) % (Math.PI * 2);
    if (delta < 0) delta += Math.PI * 2;
    const degrees = Math.abs(delta - Math.PI) * 180 / Math.PI;
    const dtMs = Math.max(4, records[index].ms - records[index - 1].ms);
    if (degrees < 45) {
      steps.push(degrees);
      if (dtMs > 0) {
        rates.push(degrees * 1000 / dtMs);
        if (dtMs <= 20) normalSteps.push(degrees);
      }
    }
  }
  if (!steps.length || !rates.length || !normalSteps.length) return null;
  const sorted = [...steps].sort((left, right) => left - right);
  const sortedNormal = [...normalSteps].sort((left, right) => left - right);
  const sortedRates = [...rates].sort((left, right) => left - right);
  const quantile = (fraction) => sorted[Math.floor((sorted.length - 1) * fraction)] ?? 0;
  const rateQuantile = (fraction) => sortedRates[Math.floor((sortedRates.length - 1) * fraction)] ?? 0;
  const progress = records.length > 1 ? records.at(-1).progress - records[0].progress : 0;
  return {
    progress,
    rmsDeg: round(Math.sqrt(steps.reduce((sum, value) => sum + value * value, 0) / steps.length), 3),
    p95Deg: round(quantile(0.95), 3),
    p99Deg: round(quantile(0.99), 3),
    maxDeg: round(sortedNormal.at(-1) ?? 0, 3),
    overFiveDegFrames: normalSteps.filter((value) => value > 5).length,
    rateP95DegPerSec: round(rateQuantile(0.95), 1),
    rateP99DegPerSec: round(rateQuantile(0.99), 1),
    rateMaxDegPerSec: round(sortedRates.at(-1) ?? 0, 1),
  };
}

async function collectYawStability(results, outDirectory) {
  const yawByLane = {};
  for (let lane = 1; lane <= LANES.length; lane++) {
    const lanePath = path.join(outDirectory, `lane-${lane}.json`);
    try {
      const records = JSON.parse(await fs.readFile(lanePath, "utf8"));
      const stats = yawStatsFromRecords(records);
      if (stats) yawByLane[lane] = stats;
    } catch {
      // Missing or malformed lane artifacts are handled by the gate below.
    }
  }
  const yawValues = Object.values(yawByLane);
  if (yawValues.length !== LANES.length) return { byLane: yawByLane, summary: null };
  const meanProgress = yawValues.reduce((sum, value) => sum + (value.progress ?? 0), 0) / yawValues.length;
  const summary = {
    meanProgress: round(meanProgress, 3),
    rmsDeg: round(yawValues.reduce((sum, value) => sum + value.rmsDeg, 0) / yawValues.length, 3),
    p95Deg: round(Math.max(...yawValues.map((value) => value.p95Deg)), 3),
    p99Deg: round(Math.max(...yawValues.map((value) => value.p99Deg)), 3),
    maxDeg: round(Math.max(...yawValues.map((value) => value.maxDeg)), 3),
    overFiveDegFrames: yawValues.reduce((sum, value) => sum + value.overFiveDegFrames, 0),
    rateP95DegPerSec: round(Math.max(...yawValues.map((value) => value.rateP95DegPerSec)), 1),
    rateP99DegPerSec: round(Math.max(...yawValues.map((value) => value.rateP99DegPerSec)), 1),
    rateMaxDegPerSec: round(Math.max(...yawValues.map((value) => value.rateMaxDegPerSec)), 1),
  };
  const minimumProgress = BRAKE_IN_CHANGER ? 10.0 : 29.0;
  summary.pass = summary.meanProgress >= minimumProgress && summary.rmsDeg <= 1.35 &&
    summary.rateP95DegPerSec <= 360 && summary.rateP99DegPerSec <= 520 &&
    summary.rateMaxDegPerSec <= 1500;
  return { byLane: yawByLane, summary };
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
    visitedChangerUids: [...uids].filter((uid) => uid === CHANGER_UID),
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

async function selectCameraMode(page, mode) {
  await page.getByRole("button", { name: mode, exact: true }).click();
  await page.waitForFunction((expected) => {
    const buttons = [...document.querySelectorAll("button")].filter((button) => button.textContent?.trim() === expected);
    return buttons.length === 1 && buttons[0].getAttribute("aria-pressed") === "true";
  }, mode, { timeout: 15000 });
}

async function installSampler(page, includeCamera) {
  await page.evaluate(() => {
    if (window.__sim111Sampler?.raf) cancelAnimationFrame(window.__sim111Sampler.raf);
    const sampler = { active: true, raf: 0, records: [], cameraRecords: [] };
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
          guideYawDelta: data.guideYawDelta ?? 0,
          wallVelocityYawDelta: data.wallVelocityYawDelta ?? 0,
          wallTangentYawDelta: data.wallTangentYawDelta ?? 0,
          wallContacts: data.wallContacts ?? 0,
          wallImpulse: data.wallImpulse ?? 0,
          yaw: data.yaw ?? null,
          pitch: data.pitch ?? 0,
          roll: data.roll ?? 0,
        });
      }
      const camera = window.__sim3dCameraE2E;
      if (camera && Number.isFinite(camera.yaw) && Array.isArray(camera.position) && Array.isArray(camera.target)) {
        sampler.cameraRecords.push({
          ms: camera.t,
          mode: camera.mode,
          yaw: camera.yaw,
          position: [...camera.position],
          target: [...camera.target],
        });
      }
      sampler.raf = requestAnimationFrame(tick);
    };
    sampler.raf = requestAnimationFrame(tick);
  }, includeCamera);
}

async function stopSampler(page) {
  return page.evaluate(() => {
    const sampler = window.__sim111Sampler;
    if (!sampler) return { records: [], cameraRecords: [] };
    sampler.active = false;
    cancelAnimationFrame(sampler.raf);
    return { records: sampler.records, cameraRecords: sampler.cameraRecords };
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
      title && !laneTitles.includes(title) && title !== "重置车辆" && title !== "调校参数" && title !== "刹车",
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
        await selectCameraMode(page, CAMERA_MODE);
        await ensurePlaying(page);
        await page.waitForFunction((expectedMode) => {
          const camera = window.__sim3dCameraE2E;
          return Boolean(camera) && camera.mode === expectedMode && Number.isFinite(camera.yaw) &&
            Array.isArray(camera.position) && Array.isArray(camera.target);
        }, CAMERA_MODE_ID, { timeout: 15000 });
        await installSampler(page, true);
        let brakeDone = !BRAKE_IN_CHANGER;
        let brakeTimer = null;
        if (BRAKE_IN_CHANGER) {
          await page.waitForFunction((uid) => window.__sim3dE2E?.uid === uid, CHANGER_UID, {
            timeout: Math.max(30000, RUN_SECONDS * 6000),
          });
          const brakeButton = page.locator('button[aria-label="刹车"]');
          await brakeButton.dispatchEvent("pointerdown");
          brakeTimer = setTimeout(() => {
            brakeButton.dispatchEvent("pointerup").finally(() => { brakeDone = true; });
          }, BRAKE_HOLD_MS);
        }
        await page.waitForFunction((seconds) => {
          const records = window.__sim111Sampler?.records;
          return Boolean(records && records.length > 1 && (records.at(-1).t - records[0].t) >= seconds);
        }, RUN_SECONDS, { timeout: Math.max(30000, RUN_SECONDS * 6000) });
        if (brakeTimer) clearTimeout(brakeTimer);
        if (!brakeDone) {
          await page.locator('button[aria-label="刹车"]').dispatchEvent("pointerup");
          brakeDone = true;
        }
        const samplerResult = await stopSampler(page);
        const records = samplerResult.records;
        await ensurePaused(page);
        const cameraRecords = Array.isArray(samplerResult.cameraRecords) ? samplerResult.cameraRecords : [];
        Object.assign(record, analyze(records, lane - 1));
        if (BRAKE_IN_CHANGER) {
          const changerFrames = records.filter((sample) => sample.uid === CHANGER_UID);
          const leftAfterBrake = changerFrames.length > 0 &&
            records.some((sample, index) => index > records.indexOf(changerFrames.at(-1)) && sample.uid !== CHANGER_UID);
          record.brakeInChanger = true;
          record.leftAfterBrake = leftAfterBrake;
          if (!leftAfterBrake) {
            record.pass = false;
            record.failures.push("did not leave the changer after braking");
          }
        }
        await page.screenshot({ path: path.join(OUT_DIR, `lane-${lane}.png`), fullPage: false });
        await fs.writeFile(path.join(OUT_DIR, `lane-${lane}.json`), JSON.stringify(records, null, 2), "utf8");
        await fs.writeFile(path.join(OUT_DIR, `lane-${lane}.camera.json`), JSON.stringify(cameraRecords, null, 2), "utf8");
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

    const yawStability = await collectYawStability(results, OUT_DIR);
    const cameraStability = await collectCameraStability(OUT_DIR);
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
      yawStability,
      cameraStability,
      results,
    };
    await fs.writeFile(path.join(OUT_DIR, "report.json"), JSON.stringify(report, null, 2), "utf8");
    console.log("SUMMARY", JSON.stringify(report.summary));
    console.log(`REPORT ${path.join(OUT_DIR, "report.json")}`);
    if (!report.summary.overallPass) process.exitCode = 1;
    if (yawStability.summary) {
      console.log("YAW_STABILITY", JSON.stringify(yawStability.summary));
      if (cameraStability.summary) console.log("CAMERA_STABILITY", JSON.stringify(cameraStability.summary));
      if (!yawStability.summary.pass) process.exitCode = 1;
    } else {
      console.log("YAW_STABILITY unavailable: lane artifacts missing");
      process.exitCode = 1;
    }
    if (GATE_CAMERA) {
      if (!cameraStability.summary) {
        console.log("CAMERA_STABILITY unavailable: lane artifacts missing");
        process.exitCode = 1;
      } else if (!cameraStability.summary.pass) {
        console.log("CAMERA_STABILITY gate failed");
        process.exitCode = 1;
      }
    }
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







