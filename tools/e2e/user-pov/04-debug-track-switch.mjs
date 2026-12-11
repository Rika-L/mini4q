const task = await taskSpace(271);
const page = task.page("p1");
await page.goto("http://localhost:3100/simulator?debug=" + Date.now(), { waitUntil: "domcontentloaded", timeout: 60000 });
await page.waitForSelector('button[title="第 1 车道"]', { state: "visible", timeout: 30000 });
console.log("BEFORE", JSON.stringify(await page.evaluate(() => ({
  tracks: [...document.querySelectorAll('button[aria-pressed]')].map(b => ({ title: b.title, pressed: b.getAttribute('aria-pressed') })),
  d: { uid: window.__sim3dE2E?.uid, t: window.__sim3dE2E?.t },
}))));
await page.click('button[title="峡谷杯 · 千折回响"]', { label: "select canyon track" });
await page.waitForTimeout(1000);
console.log("AFTER", JSON.stringify(await page.evaluate(() => ({
  tracks: [...document.querySelectorAll('button[aria-pressed]')].map(b => ({ title: b.title, pressed: b.getAttribute('aria-pressed') })),
  d: { uid: window.__sim3dE2E?.uid, t: window.__sim3dE2E?.t },
}))));
console.log(await page.snapshot());
