const task = await taskSpace(`user-pov simulator verification ${Date.now()}`);
const page = task.page("p1");
await page.goto("http://localhost:3100/simulator?e2e=" + Date.now(), {
  waitUntil: "domcontentloaded",
  timeout: 60000,
});
await page.waitForSelector('button[title="第 1 车道"]', { state: "visible", timeout: 30000 });
await page.waitForFunction(() => Boolean(window.__sim3dE2E), undefined, { timeout: 30000 });
console.log("SPACE_ID", task.spaceId);
console.log("PAGE", page.label, await page.url());
console.log(await page.snapshot());
