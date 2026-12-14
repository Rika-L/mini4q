const fs = require("node:fs/promises");
const path = require("node:path");
const { chromium } = require("@playwright/test");

const BASE_URL = process.env.SIM_E2E_BASE_URL ?? "http://localhost:3100";
const OUT_DIR = process.env.SIM_E2E_OUT ?? path.join(__dirname, "artifacts", "simulator-saved-track");
const CHROME = process.env.CHROME_PATH ?? "C:/Program Files/Google/Chrome/Application/chrome.exe";
const FIXTURE = path.join(__dirname, "..", "..", "src", "sim3d", "fixtures", "track-111.json");
const START_ONLY = process.env.SIM_SAVED_TRACK_START_ONLY === "1";
const REMOVE_START = process.env.SIM_SAVED_TRACK_REMOVE_START === "1";
const DRIVE_DISTANCE = Number(process.env.SIM_SAVED_TRACK_DRIVE_DISTANCE || 40);
const RATE = Number(process.env.SIM_SAVED_TRACK_RATE ?? 1);
const STABLE_FRAME_MAX_MS = 35;
const CAMERA_MAX_STABLE_YAW_DEG = 6;
const CAMERA_MAX_STABLE_YAW_P95_DEG = 2;
const CAMERA_MODES = [
  { label: "跟随", id: "follow" },
  { label: "小车视角", id: "onboard" },
];

function percentile(values, p) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const index = (sorted.length - 1) * p;
  const lo = Math.floor(index);
  const hi = Math.ceil(index);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (index - lo);
}

function cameraYawStats(records, rate = 1) {
  const steps = [];
  let stutterFrames = 0;
  for (let index = 1; index < records.length; index++) {
    const previous = records[index - 1];
    const record = records[index];
    if (!Number.isFinite(previous.yaw) || !Number.isFinite(record.yaw)) continue;
    const dtMs = Math.max(0, record.ms - previous.ms);
    let delta = (record.yaw - previous.yaw + Math.PI) % (Math.PI * 2);
    if (delta < 0) delta += Math.PI * 2;
    // Normalize to simulated-frame degrees: at 2x the physics advances twice
    // as far per rendered frame, so a real corner legitimately turns ~2x more
    // per frame. Dividing by rate keeps the fixed gate thresholds meaningful.
    const degrees = Math.abs(delta - Math.PI) * 180 / Math.PI / rate;
    if (dtMs > STABLE_FRAME_MAX_MS) stutterFrames++;
    else steps.push(degrees);
  }
  if (!records.length) return null;
  return {
    samples: records.length,
    stableCount: steps.length,
    maxStableYawDeg: steps.length ? Math.max(...steps) : null,
    p95StableYawDeg: percentile(steps, 0.95),
    stutterFrames,
  };
}

if (process.env.SIM_SELF_TEST === "1") {
  const records = [
    { ms: 0, yaw: 0 },
    { ms: 16, yaw: 0.02 },
    { ms: 32, yaw: 0.04 },
  ];
  const base = cameraYawStats(records, 1);
  const double = cameraYawStats(records, 2);
  if (!base || !double ||
      Math.abs(base.p95StableYawDeg - 2 * double.p95StableYawDeg) > 1e-9 ||
      Math.abs(base.maxStableYawDeg - 2 * double.maxStableYawDeg) > 1e-9) {
    throw new Error(`camera rate normalization failed: ${JSON.stringify({ base, double })}`);
  }
  const stutter = cameraYawStats([
    { ms: 0, yaw: 0 },
    { ms: 100, yaw: 0.5 },
    { ms: 116, yaw: 0.51 },
  ], 1);
  if (!stutter || stutter.stutterFrames !== 1 || stutter.stableCount !== 1) {
    throw new Error(`stutter frame handling failed: ${JSON.stringify(stutter)}`);
  }
  console.log("SELFTEST saved-track camera rate normalization ok");
  console.log("SELFTEST saved-track stutter frame handling ok");
  process.exit(0);
}

async function main() {
  await fs.mkdir(OUT_DIR, { recursive: true });
  const fixture = JSON.parse(await fs.readFile(FIXTURE, "utf8"));
  const pieces = START_ONLY
    ? fixture.pieces.filter((piece) => piece.defId.startsWith("start"))
    : REMOVE_START
      ? fixture.pieces.filter((piece) => !piece.defId.startsWith("start"))
      : fixture.pieces;
  const track = { ...fixture, pieces };
  track.id = `e2e-saved-${Date.now()}`;
  track.name = "已保存赛道模拟验证";

  const browser = await chromium.launch({ headless: true, executablePath: CHROME });
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  const errors = [];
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
    await page.evaluate(async (saved) => {
      const request = indexedDB.open("mini4qu", 1);
      request.onupgradeneeded = () => {
        const database = request.result;
        if (!database.objectStoreNames.contains("tracks")) {
          database.createObjectStore("tracks", { keyPath: "id" });
        }
        if (!database.objectStoreNames.contains("drafts")) {
          database.createObjectStore("drafts", { keyPath: "id" });
        }
      };
      const db = await new Promise((resolve, reject) => {
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      const tx = db.transaction("tracks", "readwrite");
      tx.objectStore("tracks").put({
        id: saved.id,
        name: saved.name,
        updatedAt: saved.updatedAt,
        track: saved,
      });
      await new Promise((resolve, reject) => {
        tx.oncomplete = resolve;
        tx.onerror = () => reject(tx.error);
      });
      db.close();
    }, track);

    await page.goto(`${BASE_URL}/simulator?seed=${Date.now()}`, { waitUntil: "domcontentloaded", timeout: 60000 });
    await page.waitForFunction((id) => window.__simSavedTrackPicker?.ids().includes(id), track.id, { timeout: 30000 });
    const ids = await page.evaluate(() => window.__simSavedTrackPicker.ids());
    if (!ids.includes(track.id)) throw new Error(`saved track not listed: ${ids.join(",")}`);

    await page.evaluate((id) => window.__simSavedTrackPicker.select(id), track.id);
    await page.waitForFunction((name) => {
      return document.body.innerText.includes(name) && Boolean(window.__sim3dE2E);
    }, track.name, { timeout: 30000 });

    const telemetryVersion = await page.evaluate(() => window.__sim3dE2E?.telemetryVersion ?? null);
    if (telemetryVersion !== 2) {
      throw new Error(`telemetryVersion=${telemetryVersion}, expected 2; the server is serving an old bundle`);
    }

    const selected = await page.evaluate((name) => ({
      label: document.body.innerText.includes(name),
      telemetry: Boolean(window.__sim3dE2E),
    }), track.name);

    const runs = [];
    if (![0.5, 1, 2].includes(RATE)) throw new Error(`SIM_SAVED_TRACK_RATE=${RATE} is not a supported rate`);
    await page.getByRole("button", { name: `${RATE}×`, exact: true }).click();
    for (const mode of CAMERA_MODES) {
      await page.getByRole("button", { name: mode.label, exact: true }).click();
      await page.waitForFunction((expected) => {
        const camera = window.__sim3dCameraE2E;
        return Boolean(camera) && camera.mode === expected && Number.isFinite(camera.yaw);
      }, mode.id, { timeout: 15000 });

      const resetButton = page.locator('button[aria-label="重置"]');
      if (await resetButton.count()) await resetButton.first().click();

      await page.evaluate(() => {
        if (window.__simSavedCameraSampler?.raf) cancelAnimationFrame(window.__simSavedCameraSampler.raf);
        const sampler = { active: true, raf: 0, records: [] };
        window.__simSavedCameraSampler = sampler;
        const tick = () => {
          if (!sampler.active) return;
          const camera = window.__sim3dCameraE2E;
          if (camera && Number.isFinite(camera.yaw) && Array.isArray(camera.position) && Array.isArray(camera.target)) {
            sampler.records.push({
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
      });

      await page.getByRole("button", { name: "播放", exact: true }).click();
      const startProgress = await page.evaluate(() => window.__sim3dE2E?.progress ?? null);
      await page.waitForFunction(({ start, minDistance }) => {
        const sample = window.__sim3dE2E;
        return sample && Number.isFinite(sample.progress) && sample.progress - start > minDistance;
      }, { start: startProgress ?? 0, minDistance: DRIVE_DISTANCE }, { timeout: 45000 });

      const driven = await page.evaluate(() => {
        const sample = window.__sim3dE2E;
        const sampler = window.__simSavedCameraSampler;
        if (sampler?.raf) cancelAnimationFrame(sampler.raf);
        if (sampler) sampler.active = false;
        return {
          progress: sample?.progress ?? null,
          speed: sample?.speed ?? null,
          uid: sample?.uid ?? null,
          grounded: sample?.hit ?? null,
          cameraRecords: Array.isArray(sampler?.records) ? sampler.records : [],
        };
      });
      const camera = cameraYawStats(driven.cameraRecords, RATE);
      const drivePass = Number.isFinite(driven.progress) &&
        driven.progress - (startProgress ?? 0) > DRIVE_DISTANCE && driven.speed > 0.1 && driven.grounded;
      const cameraPass = Boolean(
        camera &&
        camera.stableCount > 10 &&
        Number.isFinite(camera.maxStableYawDeg) &&
        camera.maxStableYawDeg <= CAMERA_MAX_STABLE_YAW_DEG &&
        Number.isFinite(camera.p95StableYawDeg) &&
        camera.p95StableYawDeg <= CAMERA_MAX_STABLE_YAW_P95_DEG,
      );
      runs.push({
        mode: mode.id,
        driven: { ...driven, cameraRecords: undefined },
        camera,
        drivePass,
        cameraPass,
        pass: drivePass && cameraPass,
      });
      await page.getByRole("button", { name: "暂停", exact: true }).click().catch(() => {});
      if (mode.id === "follow") await page.screenshot({ path: path.join(OUT_DIR, "saved-track.png"), fullPage: false });
    }

    await page.evaluate(() => window.__simSavedTrackPicker.select("__default__"));
    await page.waitForFunction((name) => document.body.innerText.includes(name), fixture.name, { timeout: 30000 });

    report = {
      generatedAt: new Date().toISOString(),
      baseUrl: BASE_URL,
      rate: RATE,
      savedTrackId: track.id,
      selected,
      runs,
      ids,
      errors,
      pass: selected.label && selected.telemetry &&
        runs.length === CAMERA_MODES.length && runs.every((run) => run.pass) && errors.length === 0,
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
