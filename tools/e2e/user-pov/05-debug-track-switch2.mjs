const task = await taskSpace(271);
const page = task.page("p1");
await page.goto("http://localhost:3100/simulator?debug2=" + Date.now(), { waitUntil: "domcontentloaded", timeout: 60000 });
await page.waitForFunction(() => Boolean(window.__sim3dE2E), undefined, { timeout: 30000 });
console.log("BEFORE", JSON.stringify(await page.evaluate(() => ({ uid: window.__sim3dE2E?.uid, pressed: [...document.querySelectorAll('button[aria-pressed]')].filter(b => b.title).map(b => [b.title, b.getAttribute('aria-pressed')]) }))));
await page.click('button[title="峡谷杯 · 千折回响"]', { label: "select canyon track" });
await page.waitForTimeout(1500);
console.log("AFTER", JSON.stringify(await page.evaluate(() => ({ uid: window.__sim3dE2E?.uid, pressed: [...document.querySelectorAll('button[aria-pressed]')].filter(b => b.title).map(b => [b.title, b.getAttribute('aria-pressed')]) }))));
