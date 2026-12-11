const fs = require("node:fs/promises");
const path = require("node:path");
const { chromium } = require("@playwright/test");

const BASE_URL = process.env.SIM_E2E_BASE_URL ?? "http://localhost:3100";
const OUT_DIR = process.env.SIM_E2E_OUT ?? path.join(__dirname, "artifacts", "simulator-saved-track");
const CHROME = process.env.CHROME_PATH ?? "C:/Program Files/Google/Chrome/Application/chrome.exe";
const FIXTURE = path.join(__dirname, "..", "..", "src", "sim3d", "fixtures", "track-111.json");
const START_ONLY = process.env.SIM_SAVED_TRACK_START_ONLY === "1";
const REMOVE_START = process.env.SIM_SAVED_TRACK_REMOVE_START === "1";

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
    await page.waitForFunction(() => {
      return document.body.innerText.includes("已保存赛道模拟验证") && Boolean(window.__sim3dE2E);
    }, undefined, { timeout: 30000 });

    const selected = await page.evaluate(() => ({
      label: document.body.innerText.includes("已保存赛道模拟验证"),
      telemetry: Boolean(window.__sim3dE2E),
    }));
    await page.screenshot({ path: path.join(OUT_DIR, "saved-track.png"), fullPage: false });

    await page.evaluate(() => window.__simSavedTrackPicker.select("__default__"));
    await page.waitForFunction(() => document.body.innerText.includes("111 · 基线刷新测试"), undefined, { timeout: 30000 });

    report = {
      generatedAt: new Date().toISOString(),
      baseUrl: BASE_URL,
      savedTrackId: track.id,
      selected,
      ids,
      errors,
      pass: selected.label && selected.telemetry && errors.length === 0,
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
