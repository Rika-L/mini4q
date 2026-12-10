const OUT = "E:/mini4qu-sim3d/tools/e2e/user-pov";
const task = await taskSpace(271);
const page = task.page("p1");
await page.goto("http://localhost:3100/simulator?arch=" + Date.now(), { waitUntil: "domcontentloaded", timeout: 60000 });
await page.waitForFunction(() => Boolean(window.__sim3dE2E), undefined, { timeout: 30000 });
await page.click('button[title="峡谷杯 · 千折回响"]', { label: "select canyon" });
await page.waitForFunction(() => document.querySelector('button[title="峡谷杯 · 千折回响"]')?.getAttribute("aria-pressed") === "true", undefined, { timeout: 30000 });
await page.waitForFunction(() => window.__sim3dE2E?.uid === "original-canyon-echo-0", undefined, { timeout: 30000 });
await page.click('button[title="第 3 车道"]', { label: "select lane 3" });
await page.click('loc=role:button[name="跟随"]', { label: "follow camera" });
await page.click('button[aria-label="播放"]', { label: "play" });
for (const [progress, camera, name] of [[1.3, "跟随", "canyon-arch-1.3-follow"], [2.0, "跟随", "canyon-arch-2.0-follow"], [3.0, "跟随", "canyon-arch-3.0-follow"], [3.0, "小车视角", "canyon-arch-3.0-onboard"]]) {
  await page.click(`loc=role:button[name="${camera}"]`, { label: "camera " + camera });
  await page.waitForFunction((p) => window.__sim3dE2E?.progress >= p, progress, { timeout: 30000 });
  await page.screenshot({ path: `${OUT}/${name}.png` });
  console.log("SHOT", name, JSON.stringify(await page.evaluate(() => { const d = window.__sim3dE2E; return { p: d.progress, y: d.y, hereY: d.hereY, raw: d.rawGroundY, hit: d.hit, uid: d.uid }; })));
}
