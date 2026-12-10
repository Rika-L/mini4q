const task = await taskSpace(271);
const page = task.page("p1");
console.log(JSON.stringify(await page.evaluate(() => ({
  url: location.href,
  d: window.__sim3dE2E ? { t: window.__sim3dE2E.t, p: window.__sim3dE2E.progress, uid: window.__sim3dE2E.uid, lane: window.__sim3dE2E.lane, y: window.__sim3dE2E.y } : null,
  buttons: [...document.querySelectorAll('button[aria-label]')].map(b => b.getAttribute('aria-label')),
  sampler: window.__povSampler ? { active: window.__povSampler.active, n: window.__povSampler.records.length } : null,
})), null, 2));
