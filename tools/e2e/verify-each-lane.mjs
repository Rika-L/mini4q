const task = await taskSpace("sim3d all lanes strict");
const page = task.page("p1");
await page.goto("http://localhost:3100/simulator", { waitUntil: "domcontentloaded", timeout: 60000 });
await page.waitForTimeout(5000);
await page.click('button[aria-label="播放"]', { label: "play" });
for (let lane = 1; lane <= 5; lane++) {
  await page.click(`role:button[name="${lane}"]`, { label: `lane ${lane}` });
  await page.waitForTimeout(1200); // 等换道过渡完成
  let samples = [];
  for (let i = 0; i < 8; i++) {
    await page.waitForTimeout(350);
    const d = await page.evaluate(() => window.__laneCheck);
    if (d) samples.push(d);
  }
  // 统计：最近车道是否为目标车道
  let correct = 0, total = 0, minDist = 99, maxDist = 0;
  for (const s of samples) {
    const nearest = s.distances.indexOf(Math.min(...s.distances)) + 1;
    if (nearest === lane) correct++;
    total++;
    const target = s.distances[lane - 1];
    minDist = Math.min(minDist, target);
    maxDist = Math.max(maxDist, target);
  }
  console.log(`lane${lane}: correct=${correct}/${total} dist=${minDist.toFixed(3)}~${maxDist.toFixed(3)}m all=${samples[0]?.distances.map(d=>d.toFixed(2)).join('/')}`);
}
await task.finish({ keep: ["p1"] });
