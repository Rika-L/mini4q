/**
 * Real-browser regression for the exact scenario the user reported: the car
 * getting stuck at the 闪电飞龙换道器 (lightning-dragon changer). Injects a
 * saved track built around that changer, drives every lane, brakes inside the
 * changer, and requires the car to leave it without a sustained stall.
 */
const fs = require("node:fs/promises");
const path = require("node:path");
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "@playwright/test");

const BASE_URL = process.env.SIM_E2E_BASE_URL ?? "http://127.0.0.1:3102";
const OUT_DIR = path.resolve(process.env.SIM_E2E_OUT ?? "tools/e2e/artifacts/simulator-lightning-changer");
const CHROME = process.env.CHROME_PATH ?? "C:/Program Files/Google/Chrome/Application/chrome.exe";
const RUN_MS = Number(process.env.SIM_LIGHTNING_RUN_MS ?? 20000);
const BRAKE_MS = Number(process.env.SIM_LIGHTNING_BRAKE_MS ?? 500);
const WEAK_TUNING = process.env.SIM_LIGHTNING_WEAK_TUNING === "1";
const HIGH_TUNING = process.env.SIM_LIGHTNING_HIGH_TUNING === "1";
const RATE = Number(process.env.SIM_LIGHTNING_RATE ?? 1);
const CHANGER_UID = "lightning-2";
const CAMERA_MODE = process.env.SIM_LIGHTNING_CAMERA_MODE || "跟随";
function cameraModeId(mode, fallback) {
  const value = String(mode).toLowerCase();
  if (value === "orbit" || mode === "环绕") return "orbit";
  if (value === "onboard" || ["小车视角", "车载", "小车"].includes(mode)) return "onboard";
  if (value === "follow" || mode === "跟随") return "follow";
  return fallback;
}
const CAMERA_MODE_ID = process.env.SIM_LIGHTNING_CAMERA_MODE_ID || cameraModeId(CAMERA_MODE, "follow");
// Reuse the main gate's camera-stability semantics: dropped frames are
// stutter, not a yaw whip. These are report-only until measured.
const CAMERA_STABLE_FRAME_MAX_MS = 35;
const CAMERA_MAX_YAW_STEP_DEG = 6;
const CAMERA_MAX_YAW_P95_DEG = 2;

function shortestAngleDelta(from, to) {
  let delta = (to - from + Math.PI) % (Math.PI * 2);
  if (delta < 0) delta += Math.PI * 2;
  return delta - Math.PI;
}

function percent(values, p) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const index = (sorted.length - 1) * p;
  const lo = Math.floor(index);
  const hi = Math.ceil(index);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (index - lo);
}

/** Camera yaw stability over one changer run; stutter frames are excluded. */
function analyzeCamera(records, rate = 1) {
  const steps = [];
  let stutter = 0;
  let teleports = 0;
  let maxStepIndex = -1;
  let maxDegree = 0;
  // The chase camera re-anchors one render frame after a vehicle reset (see
  // realignFramesLeft in freebody-scene.tsx), so the yaw snap lands on the
  // frame after the progress reset. Exclude both frames.
  let respawnGraceFrames = 0;
  for (let index = 1; index < records.length; index++) {
    const previous = records[index - 1];
    const current = records[index];
    const dt = current.ms - previous.ms;
    // Normalize to simulated-frame degrees: at 2x the physics advances twice
    // as far per rendered frame, so a real corner legitimately turns ~2x more
    // per frame (S356/S357). Dividing by rate keeps the gate rate-independent.
    const degrees = Math.abs(shortestAngleDelta(previous.yaw, current.yaw)) * 180 / Math.PI / rate;
    // A respawn resets progress to zero and legitimately hard-snaps the
    // chase camera to the spawn heading. Treat it like the main gate's reset
    // frame: exclude it from the continuous-stability gate, but still count
    // it so an excessive snap cannot hide inside a "stutter" bucket.
    const teleported = Number.isFinite(previous.progress) && Number.isFinite(current.progress) &&
      current.progress < previous.progress - 0.5;
    if (teleported || respawnGraceFrames > 0) {
      if (teleported) respawnGraceFrames = 2;
      else respawnGraceFrames--;
      teleports++;
      continue;
    }
    if (dt <= CAMERA_STABLE_FRAME_MAX_MS) steps.push(degrees);
    else stutter++;
    if (degrees > maxDegree) {
      maxDegree = degrees;
      maxStepIndex = index;
    }
  }
  const max = steps.length ? Math.max(...steps) : null;
  const p95 = percent(steps, 0.95);
  return {
    samples: records.length,
    maxYawStepDeg: max,
    p95YawStepDeg: p95,
    maxStepIndex,
    maxStepAtMs: records[maxStepIndex]?.ms ?? null,
    firstMs: records[0]?.ms ?? null,
    aroundMax: maxStepIndex > 0
      ? records.slice(Math.max(0, maxStepIndex - 2), maxStepIndex + 2).map((record) => ({
          yaw: record.yaw, ms: record.ms, mode: record.mode, progress: record.progress,
        }))
      : null,
    stutterFrames: stutter,
    teleportFrames: teleports,
    pass: steps.length > 30 && (max ?? Infinity) <= CAMERA_MAX_YAW_STEP_DEG &&
      (p95 ?? Infinity) <= CAMERA_MAX_YAW_P95_DEG,
  };
}

/** Return the index of the first sample after the initial changer run. */
function firstChangerExit(samples) {
  let seen = false;
  for (let index = 0; index < samples.length; index++) {
    if (samples[index].uid === CHANGER_UID) {
      seen = true;
    } else if (seen) {
      return index;
    }
  }
  return -1;
}

/** Analyze only the first changer visit so a lap around the loop is ignored. */
function analyzeFirstRun(samples) {
  const exitIndex = firstChangerExit(samples);
  const firstRunEnd = exitIndex >= 0 ? exitIndex : samples.length;
  const runSamples = samples.slice(0, firstRunEnd);
  const changerSamples = runSamples.filter((entry) => entry.uid === CHANGER_UID);
  const brakeFrames = changerSamples.filter((entry) => entry.braking).length;
  let longestStall = 0;
  let stall = 0;
  for (const entry of changerSamples) {
    if (Number(entry.speed) < 0.2) {
      stall++;
      longestStall = Math.max(longestStall, stall);
    } else stall = 0;
  }
  const airborne = runSamples.filter((entry) => entry.hit === false).length;
  const airborneUids = [...new Set(runSamples.filter((entry) => entry.hit === false).map((entry) => entry.uid))];
  const airborneOutsideChanger = runSamples.filter((entry) => entry.hit === false && entry.uid !== CHANGER_UID).length;
  const gaps = runSamples.filter((entry) => entry.hit === false && Number.isFinite(entry.y) && Number.isFinite(entry.hereY))
    .map((entry) => entry.y - entry.hereY);
  const maxAirGap = gaps.length ? Math.max(...gaps) : 0;
  return { exitIndex, changerSamples, runSamples, brakeFrames, longestStall, airborne, airborneUids, airborneOutsideChanger, maxAirGap };
}

if (process.env.SIM_SELF_TEST === "1") {
  // A lap that re-enters the changer must not inflate the first-run stats.
  const replay = [
    { uid: "lightning-0", speed: 2, hit: true, progress: 0 },
    { uid: CHANGER_UID, speed: 2, hit: true, progress: 1 },
    { uid: CHANGER_UID, speed: 0.1, hit: true, progress: 1 },
    { uid: "lightning-3", speed: 2, hit: true, progress: 2 },
    { uid: CHANGER_UID, speed: 2, hit: false, y: 0.3, hereY: 0.25, progress: 3 },
  ];
  const stats = analyzeFirstRun(replay);
  if (stats.exitIndex !== 3 || stats.changerSamples.length !== 2 || stats.longestStall !== 1 ||
      stats.airborne !== 0 || stats.airborneOutsideChanger !== 0) {
    throw new Error(`first-run analysis failed: ${JSON.stringify(stats)}`);
  }
  const airborneRun = [
    { uid: CHANGER_UID, speed: 2, hit: true, progress: 0 },
    { uid: CHANGER_UID, speed: 2, hit: false, y: 0.3, hereY: 0.2, progress: 1 },
    { uid: "lightning-3", speed: 2, hit: true, progress: 2 },
  ];
  const airStats = analyzeFirstRun(airborneRun);
  if (airStats.airborne !== 1 || Math.abs(airStats.maxAirGap - 0.1) > 1e-6) {
    throw new Error(`airborne analysis failed: ${JSON.stringify(airStats)}`);
  }
  const cameraTeleport = analyzeCamera([
    { ms: 0, yaw: 0, progress: 5 },
    { ms: 16, yaw: 0.01, progress: 5.1 },
    { ms: 32, yaw: Math.PI / 2, progress: 0 },
    { ms: 48, yaw: Math.PI / 2 + 0.01, progress: 0.01 },
  ]);
  if (cameraTeleport.teleportFrames !== 2 ||
      Math.abs(cameraTeleport.maxYawStepDeg - 0.01 * 180 / Math.PI) > 1e-6) {
    throw new Error(`camera teleport exclusion failed: ${JSON.stringify(cameraTeleport)}`);
  }
  console.log("SELFTEST first changer exit detection ok");
  console.log("SELFTEST first-run stall/airborne analysis ok");
  console.log("SELFTEST camera teleport exclusion ok");
  process.exit(0);
}

async function applyWeakTuning(page) {
  // The worst case for a stuck car is a weak motor with sticky, unassisted
  // walls. These are the exact extremes covered by the unit tests; drive them
  // in a real browser too. Slider order: maxSpeed, engineForce, wheelGrip,
  // lateralGripMu, frictionCircleStrength, wallAssist, wallFriction, brakeForce.
  await page.locator('button[aria-label="调校参数"]').click();
  const sliders = page.locator('input[type="range"]');
  await sliders.nth(0).fill("1");   // 最高速度：覆盖最小可达速度下的换道器卡死回归
  await sliders.nth(1).fill("0.1"); // 马达力
  await sliders.nth(5).fill("0");   // 导轮助力
  await sliders.nth(6).fill("0.1"); // 墙面摩擦
  await page.locator('button[aria-label="调校参数"]').click();
}

async function applyHighTuning(page) {
  // Fast mini car: high top speed and motor, default grip/assist. Exercises
  // the changer at the fastest UI-reachable lap speed (the weak mode covers
  // the opposite extreme). Slider order matches applyWeakTuning.
  await page.locator('button[aria-label="调校参数"]').click();
  const sliders = page.locator('input[type="range"]');
  await sliders.nth(0).fill("15");  // 最高速度
  await sliders.nth(1).fill("8");   // 马达力
  await page.locator('button[aria-label="调校参数"]').click();
}

function buildTrack() {
  const defs = [
    "start-120", "straight-full", "lightning-dragon-changer",
    "straight-full", "straight-full", "straight-full",
  ];
  return {
    version: 1,
    id: `e2e-lightning-${Date.now()}`,
    name: "闪电飞龙换道器真实验证",
    rails: 5,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    pieces: defs.map((defId, index) => ({
      uid: `lightning-${index}`,
      defId,
      turn: 0,
      flip: false,
      autoTurn: false,
      ...(index === 0 ? { free: { x: 0, y: 0, heading: 0 } } : {}),
    })),
  };
}

async function injectTrack(page, track) {
  await page.evaluate(async (saved) => {
    const request = indexedDB.open("mini4qu", 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains("tracks")) db.createObjectStore("tracks", { keyPath: "id" });
      if (!db.objectStoreNames.contains("drafts")) db.createObjectStore("drafts", { keyPath: "id" });
    };
    const db = await new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const tx = db.transaction("tracks", "readwrite");
    tx.objectStore("tracks").put({ id: saved.id, name: saved.name, updatedAt: saved.updatedAt, track: saved });
    await new Promise((resolve, reject) => {
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  }, track);
}

async function driveLane(page, lane, rate = 1) {
  await page.evaluate(() => window.__sim3dE2E = undefined);
  await page.click(`button[title="第 ${lane + 1} 车道"]`);
  await page.click('button[aria-label="重置"]');

  // Sample every rendered frame inside the page. A 100ms Node-side poll can
  // miss a short stall or a couple of airborne frames entirely, which is
  // exactly the failure mode this regression is meant to catch.
  await page.evaluate(({ changerUid, brakeMs }) => {
    if (window.__lightningSampler?.raf) cancelAnimationFrame(window.__lightningSampler.raf);
    const sampler = { active: true, raf: 0, records: [], cameraRecords: [], braked: false, changerFrames: 0 };
    window.__lightningSampler = sampler;
    const brakeButton = document.querySelector('button[aria-label="刹车"]');
    const tick = () => {
      if (!sampler.active) return;
      const data = window.__sim3dE2E;
      if (data && Number.isFinite(data.x)) {
        if (data.uid === changerUid) sampler.changerFrames++;
        sampler.records.push({
          t: data.t, uid: data.uid ?? null, speed: data.speed,
          progress: data.progress, hit: Boolean(data.hit),
          y: data.y ?? null, hereY: data.hereY ?? null,
          braking: Boolean(data.braking),
        });
        // Trigger the brake from inside the page the moment the car is well
        // inside the changer. The old 100ms Node-side poll missed this window
        // at 2x (the car crossed the changer in <100ms of real time), leaving
        // brakeFrames=0 even though the button was eventually pressed.
        if (!sampler.braked && sampler.changerFrames > 5 && brakeButton) {
          sampler.braked = true;
          brakeButton.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
          setTimeout(() => {
            brakeButton.dispatchEvent(new PointerEvent("pointerup", { bubbles: true }));
          }, brakeMs);
        }
      }
      const camera = window.__sim3dCameraE2E;
      if (camera && Number.isFinite(camera.yaw)) {
        sampler.cameraRecords.push({
          ms: camera.t, yaw: camera.yaw, mode: camera.mode,
          progress: data ? data.progress : null,
        });
      }
      sampler.raf = requestAnimationFrame(tick);
    };
    sampler.raf = requestAnimationFrame(tick);
  }, { changerUid: CHANGER_UID, brakeMs: BRAKE_MS });

  await page.click('button[aria-label="播放"]');

  const start = Date.now();
  let braked = false;
  let samples = [];
  while (Date.now() - start < RUN_MS) {
    await page.waitForTimeout(100);
    const entry = await page.evaluate((changerUid) => {
      const records = window.__lightningSampler?.records ?? [];
      let seenChanger = false;
      let exited = false;
      for (const item of records) {
        if (item.uid === changerUid) seenChanger = true;
        else if (seenChanger) { exited = true; break; }
      }
      return { changer: records.filter((item) => item.uid === changerUid).length, exited };
    }, CHANGER_UID);
    braked = await page.evaluate(() => Boolean(window.__lightningSampler?.braked));
    if (entry.exited) {
      // Stop at the first exit: a weak motor loops the short closed track and
      // re-enters the changer, which would otherwise inflate cumulative frame
      // counts and hide the "leaves after braking" semantics we want to test.
      samples = await page.evaluate(() => {
        const sampler = window.__lightningSampler;
        if (!sampler) return { records: [], cameraRecords: [] };
        sampler.active = false;
        cancelAnimationFrame(sampler.raf);
        return { records: sampler.records, cameraRecords: sampler.cameraRecords };
      });
      break;
    }
  }
  await page.click('button[aria-label="暂停"]').catch(() => {});
  if (!samples.length) {
    samples = await page.evaluate(() => {
      const sampler = window.__lightningSampler;
      if (!sampler) return { records: [], cameraRecords: [] };
      sampler.active = false;
      cancelAnimationFrame(sampler.raf);
      return { records: sampler.records, cameraRecords: sampler.cameraRecords };
    });
  }

  const records = Array.isArray(samples) ? samples : samples.records;
  const cameraRecords = Array.isArray(samples.cameraRecords) ? samples.cameraRecords : [];
  const stats = analyzeFirstRun(records);
  const camera = analyzeCamera(cameraRecords, rate);
  const { exitIndex, changerSamples, runSamples, longestStall, airborne, airborneUids,
    airborneOutsideChanger, maxAirGap, brakeFrames } = stats;
  // The rAF sampler records ~10x more frames than a Node-side poll. Judge the
  // severity by clearance above the road, not by a raw frame-count threshold.
  const cameraCheck = camera.samples > 30 ? camera.pass : true;
  const passed = braked && brakeFrames > 0 && changerSamples.length > 0 && exitIndex >= 0 && longestStall < 180 &&
    runSamples.at(-1).progress > runSamples[0].progress + 3 && maxAirGap < 0.2 &&
    airborneOutsideChanger === 0 && cameraCheck;
  return {
    lane, braked, changerFrames: changerSamples.length, exitIndex, longestStall, airborne,
    airborneUids, airborneOutsideChanger, maxAirGap, brakeFrames, camera, passed,
  };
}

async function main() {
  await fs.mkdir(OUT_DIR, { recursive: true });
  const track = buildTrack();
  const errors = [];
  const browser = await chromium.launch({ headless: true, executablePath: CHROME });
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  page.on("pageerror", (error) => errors.push(String(error?.stack || error)));
  page.on("console", (message) => {
    if (message.type() !== "error") return;
    const text = message.text();
    if (text.includes("/_next/hmr") || text.includes("status of 404")) return;
    errors.push(text);
  });

  let report;
  try {
    await page.goto(`${BASE_URL}/?seed=${Date.now()}`, { waitUntil: "domcontentloaded", timeout: 60000 });
    await injectTrack(page, track);
    await page.goto(`${BASE_URL}/simulator?seed=${Date.now()}`, { waitUntil: "domcontentloaded", timeout: 60000 });
    await page.waitForFunction((id) => window.__simSavedTrackPicker?.ids().includes(id), track.id, { timeout: 30000 });
    await page.evaluate((id) => window.__simSavedTrackPicker.select(id), track.id);
    await page.waitForFunction((name) => document.body.innerText.includes(name) && Boolean(window.__sim3dE2E), track.name, { timeout: 30000 });
    const telemetryVersion = await page.evaluate(() => window.__sim3dE2E?.telemetryVersion ?? null);
    if (telemetryVersion !== 2) {
      throw new Error(`telemetryVersion=${telemetryVersion}, expected 2; the server is serving an old bundle`);
    }
    if (WEAK_TUNING) await applyWeakTuning(page);
    if (HIGH_TUNING) await applyHighTuning(page);
    if (CAMERA_MODE_ID !== "orbit") {
      const onboardLabels = ["小车视角", "车载", "小车", "onboard"];
      const aliases = {
        环绕: ["环绕", "orbit"],
        跟随: ["跟随", "follow"],
        orbit: ["环绕", "orbit"],
        follow: ["跟随", "follow"],
        onboard: onboardLabels,
      };
      const labels = aliases[CAMERA_MODE] || (onboardLabels.includes(CAMERA_MODE) ? onboardLabels : [CAMERA_MODE]);
      let selected = null;
      for (const label of labels) {
        const button = page.getByRole("button", { name: label, exact: true });
        if (await button.count()) {
          await button.click();
          selected = label;
          break;
        }
      }
      if (!selected) throw new Error(`camera mode button not found for ${CAMERA_MODE}; tried ${labels.join(", ")}`);
      await page.waitForFunction((mode) => window.__sim3dCameraE2E?.mode === mode &&
        Number.isFinite(window.__sim3dCameraE2E?.yaw), CAMERA_MODE_ID, { timeout: 15000 });
    }
    if (![0.5, 1, 2].includes(RATE)) throw new Error(`SIM_LIGHTNING_RATE=${RATE} is not a supported rate`);
    await page.getByRole("button", { name: `${RATE}×`, exact: true }).click();

    const lanes = [];
    for (let lane = 0; lane < 5; lane++) lanes.push(await driveLane(page, lane, RATE));
    await page.screenshot({ path: path.join(OUT_DIR, "lightning-changer.png"), fullPage: false });
    report = {
      generatedAt: new Date().toISOString(),
      baseUrl: BASE_URL,
      trackId: track.id,
      weakTuning: WEAK_TUNING,
      highTuning: HIGH_TUNING,
      rate: RATE,
      lanes,
      errors,
      pass: lanes.every((entry) => entry.passed) && errors.length === 0,
    };
  } catch (error) {
    report = {
      generatedAt: new Date().toISOString(),
      error: String(error?.stack || error),
      errors,
      pass: false,
    };
    await page.screenshot({ path: path.join(OUT_DIR, "failure.png"), fullPage: false }).catch(() => {});
  } finally {
    await browser.close();
  }
  await fs.writeFile(path.join(OUT_DIR, "report.json"), JSON.stringify(report, null, 2), "utf8");
  console.log(JSON.stringify(report, null, 2));
  if (!report.pass) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
