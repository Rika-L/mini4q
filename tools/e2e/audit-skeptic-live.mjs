/** Live cross-check: fresh __sim3dE2E quaternion vs stale React-telemetry quaternion. */
import { chromium } from "@playwright/test";

const browser = await chromium.launch({ headless: true, executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe" });
const page = await browser.newPage();
await page.goto("http://localhost:3100/simulator?audit=" + Date.now(), { waitUntil: "domcontentloaded", timeout: 60000 });
await page.reload({ waitUntil: "domcontentloaded", timeout: 60000 });
await page.waitForSelector('button[title="第 1 车道"]', { state: "visible", timeout: 30000 });
await page.waitForFunction(() => Boolean(window.__sim3dE2E), undefined, { timeout: 30000 });

// select 幻影杯 (worst heading angles) lane 2
await page.click('button[title="幻影杯 · 螺旋迷宫"]');
await page.waitForFunction(() => window.__sim3dE2E?.progress < 0.1, undefined, { timeout: 15000 });
await page.click('button[title="第 1 车道"]');
await page.click('button[aria-label="播放"]');
await page.waitForFunction(() => window.__sim3dE2E?.t > 0.05, undefined, { timeout: 10000 });

await page.evaluate(() => {
  function readTelemetry() {
    const anchor = document.querySelector('button[title="第 1 车道"]');
    const key = anchor ? Object.keys(anchor).find(k => k.startsWith("__reactFiber$")) : null;
    let f = anchor?.[key] ?? null;
    while (f) {
      const name = typeof f.type === "string" ? f.type : f.type?.name;
      if (name === "Sim3dControls") {
        let h = f.memoizedState, i = 0;
        while (h && i < 40) {
          const v = h.memoizedState;
          if (v && Array.isArray(v.position) && Array.isArray(v.quaternion)) return v;
          h = h.next; i++;
        }
        return null;
      }
      f = f.return;
    }
    return null;
  }
  const s = { active: true, raf: 0, recs: [] };
  window.__probe = s;
  const tick = () => {
    if (!s.active) return;
    const d = window.__sim3dE2E;
    if (d && Number.isFinite(d.x)) {
      const tel = readTelemetry();
      s.recs.push({
        ms: performance.now(), t: d.t, x: d.x, y: d.y, z: d.z, speed: d.speed,
        hit: d.hit, airborne: d.airborne, uid: d.uid,
        freshQ: d.quaternion ? [...d.quaternion] : null,
        staleQ: tel?.quaternion ? [...tel.quaternion] : null,
        staleT: tel?.t ?? null,
        hereY: d.hereY, rawGroundY: d.rawGroundY, rayOriginY: d.rayOriginY, prevGroundY: d.prevGroundY,
      });
    }
    s.raf = requestAnimationFrame(tick);
  };
  s.raf = requestAnimationFrame(tick);
});
await page.waitForTimeout(5000);
const recs = await page.evaluate(() => { window.__probe.active = false; cancelAnimationFrame(window.__probe.raf); return window.__probe.recs; });
await browser.close();

function fwd(q) {
  if (!Array.isArray(q) || q.length !== 4) return null;
  const [x, y, z, w] = q;
  const fx = 2*(x*z+w*y), fy = 2*(y*z-w*x), fz = 1-2*(x*x+y*y);
  const n = Math.hypot(fx,fy,fz);
  return n>1e-9 ? [fx/n,fy/n,fz/n] : null;
}
function analyze(qField) {
  const angles = [];
  for (let i=1;i<recs.length;i++) {
    const p=recs[i-1], c=recs[i];
    const f=fwd(c[qField]);
    const dx=c.x-p.x, dz=c.z-p.z, m=Math.hypot(dx,dz);
    if (f && m>1e-3) {
      const dot=(f[0]*dx+f[2]*dz)/m;
      angles.push({ i, a: Math.acos(Math.max(-1,Math.min(1,dot)))*180/Math.PI, t:c.t, uid:c.uid });
    }
  }
  const over45 = angles.filter(o=>o.a>45);
  return { count: angles.length, over45: over45.length, max: angles.length?Math.max(...angles.map(o=>o.a)).toFixed(1):null,
    top: over45.sort((a,b)=>b.a-a.a).slice(0,5).map(o=>({frame:o.i,t:o.t.toFixed(3),angle:o.a.toFixed(1),uid:o.uid})) };
}
function runs(qField) {
  const seq=[]; let cur=null;
  for (let i=1;i<recs.length;i++) {
    const p=recs[i-1], c=recs[i], f=fwd(c[qField]);
    const dx=c.x-p.x, dz=c.z-p.z, m=Math.hypot(dx,dz);
    let over=false;
    if (f && m>1e-3) { const dot=(f[0]*dx+f[2]*dz)/m; over=Math.acos(Math.max(-1,Math.min(1,dot)))*180/Math.PI>45; }
    if (over) { if(!cur) cur={start:i,end:i,startMs:c.ms,endMs:c.ms,maxA:0}; else {cur.end=i;cur.endMs=c.ms;} }
    else if (cur) { seq.push(cur); cur=null; }
  }
  if(cur)seq.push(cur);
  return seq.map(r=>({frames:r.end-r.start+1,ms:+(r.endMs-r.startMs).toFixed(1)})).sort((a,b)=>b.ms-a.ms).slice(0,3);
}
const lag = recs.map(r=>r.t-r.staleT).filter(Number.isFinite).map(v=>v*1000).sort((a,b)=>a-b);
const result = {
  frames: recs.length,
  lagMs: { min:+lag[0].toFixed(1), median:+lag[Math.floor(lag.length/2)].toFixed(1), p99:+lag[Math.floor(lag.length*0.99)].toFixed(1), max:+lag.at(-1).toFixed(1) },
  fresh: analyze("freshQ"), stale: analyze("staleQ"),
  freshRuns: runs("freshQ"), staleRuns: runs("staleQ"),
  rayMiss: recs.filter(r=>!r.hit).length,
  missYvsHere: recs.filter(r=>!r.hit && Number.isFinite(r.hereY)).slice(0,5).map(r=>({y:+r.y.toFixed(3),hereY:+r.hereY.toFixed(3),raw:+r.rawGroundY.toFixed(3),delta:+(r.y-r.hereY).toFixed(3)})),
};
console.log(JSON.stringify(result,null,2));
await import("node:fs/promises").then(fs=>fs.writeFile("E:/mini4qu-sim3d/tools/e2e/audit-skeptic-live.json",JSON.stringify(result,null,2),"utf8"));
