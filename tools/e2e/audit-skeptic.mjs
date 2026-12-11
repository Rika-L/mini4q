/**
 * Independent skeptical audit of trustworthy-report.json.
 * Recomputes from raw trace JSON with a different code path.
 * Does NOT modify src/ and does NOT trust report numbers.
 */
const fs = await import("node:fs/promises");
const path = await import("node:path");

const ROOT = "E:/mini4qu-sim3d/tools/e2e";
const report = JSON.parse(await fs.readFile(path.join(ROOT, "trustworthy-report.json"), "utf8"));

const HEADING_DEG = 45;
const LANE_TOL = 0.3;
const HEIGHT_JUMP = 0.3;
const TELEPORT_MARGIN = 0.3;
const TELEPORT_FACTOR = 3;

const r3 = (v, d = 3) => Number.isFinite(v) ? Math.round(v * 10 ** d) / 10 ** d : v;
const pct = (values, p) => {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b);
  const i = (s.length - 1) * p;
  const lo = Math.floor(i), hi = Math.ceil(i);
  return s[lo] + (s[hi] - s[lo]) * (i - lo);
};
const dist = (values) => values.length ? {
  count: values.length, max: r3(Math.max(...values)), p99: r3(pct(values, 0.99)),
  mean: r3(values.reduce((a, b) => a + b, 0) / values.length),
} : { count: 0, max: null, p99: null, mean: null };

function forwardOf(q) {
  if (!Array.isArray(q) || q.length !== 4) return null;
  const [x, y, z, w] = q;
  const fx = 2 * (x * z + w * y), fy = 2 * (y * z - w * x), fz = 1 - 2 * (x * x + y * y);
  const n = Math.hypot(fx, fy, fz);
  return n > 1e-9 ? [fx / n, fy / n, fz / n] : null;
}

async function analyzeCase(result) {
  const trace = JSON.parse(await await0(result.tracePath));
  const recs = trace.frames;
  const laneIdx = result.lane - 1;
  const angles = [];           // per-frame heading angle (aligned to recs index or null)
  const angleAt = new Array(recs.length).fill(null);
  const skippedHeading = [];
  let scriptLateralRunMs = 0, scriptLateralFrames = 0;
  const scriptEvents = [];
  for (let i = 0; i < recs.length; i++) {
    const c = recs[i];
    if (i === 0) { if (!c.quaternion) skippedHeading.push({ frame: i, reason: "first" }); continue; }
    const p = recs[i - 1];
    const dt = (c.ms - p.ms) / 1000;
    const dx = c.x - p.x, dz = c.z - p.z;
    const m = Math.hypot(dx, dz);
    const f = forwardOf(c.quaternion);
    if (f && m > 1e-3) {
      const dot = (f[0] * dx + f[2] * dz) / m;
      const a = Math.acos(Math.max(-1, Math.min(1, dot))) * 180 / Math.PI;
      angles.push(a);
      angleAt[i] = a;
      if (a > HEADING_DEG) {
        scriptLateralRunMs += dt * 1000;
        if (scriptLateralRunMs > 500) {
          scriptLateralFrames++;
          scriptEvents.push({ frame: i, t: r3(c.t), runMs: r3(scriptLateralRunMs) });
        }
      } else scriptLateralRunMs = 0;
    } else {
      skippedHeading.push({ frame: i, reason: !f ? "noQuat" : "noMotion", dtMs: r3(dt * 1000, 2) });
      // NOTE: script does NOT reset scriptLateralRunMs here
    }
  }

  // Strict runs: consecutive frames with angle > 45 (skipped frames break the run)
  const runs = [];
  let cur = null;
  for (let i = 1; i < recs.length; i++) {
    const a = angleAt[i];
    if (a !== null && a > HEADING_DEG) {
      if (!cur) cur = { start: i, end: i, startT: recs[i].t, endT: recs[i].t, startMs: recs[i].ms, endMs: recs[i].ms, maxAngle: a, frames: 1 };
      else { cur.end = i; cur.endT = recs[i].t; cur.endMs = recs[i].ms; cur.maxAngle = Math.max(cur.maxAngle, a); cur.frames++; }
    } else if (cur) { runs.push(cur); cur = null; }
  }
  if (cur) runs.push(cur);
  const runInfo = runs.map(run => {
    const spanMs = run.endMs - run.startMs;
    // inclusive duration: span + one frame interval, matching script dt accumulation
    let inclusiveMs = spanMs;
    if (run.end + 1 < recs.length) inclusiveMs += recs[run.end + 1].ms - recs[run.end].ms;
    return {
      frames: run.frames, start: run.start, end: run.end,
      tStart: r3(run.startT), tEnd: r3(run.endT),
      spanMs: r3(spanMs, 1), inclusiveMs: r3(inclusiveMs, 1),
      maxAngle: r3(run.maxAngle, 1), uid: recs[run.start].uid,
    };
  }).sort((a, b) => b.inclusiveMs - a.inclusiveMs);

  const framesOver45 = angles.filter(a => a > HEADING_DEG).length;
  const runs300to500 = runInfo.filter(r => r.inclusiveMs >= 300 && r.inclusiveMs <= 500);
  const runsOver500 = runInfo.filter(r => r.inclusiveMs > 500);

  // Ray-miss analysis
  const missIdx = [], hitIdx = [];
  recs.forEach((c, i) => (c.hit ? hitIdx : missIdx).push(i));
  const dyAll = [], dyMiss = [], dyHit = [], dyIntoMiss = [], dyOutOfMiss = [];
  for (let i = 1; i < recs.length; i++) {
    const dy = Math.abs(recs[i].y - recs[i - 1].y);
    dyAll.push(dy);
    if (!recs[i].hit && !recs[i - 1].hit) dyMiss.push(dy);
    if (recs[i].hit && recs[i - 1].hit) dyHit.push(dy);
    if (!recs[i].hit && recs[i - 1].hit) dyIntoMiss.push(dy);
    if (recs[i].hit && !recs[i - 1].hit) dyOutOfMiss.push(dy);
  }
  const laneMiss = missIdx.map(i => recs[i].distances[laneIdx]).filter(Number.isFinite);
  const laneHit = hitIdx.map(i => recs[i].distances[laneIdx]).filter(Number.isFinite);
  const yMiss = missIdx.map(i => recs[i].y), yHit = hitIdx.map(i => recs[i].y);
  // longest consecutive miss run
  let missRunMax = 0, curMiss = 0;
  for (const c of recs) { if (!c.hit) { curMiss++; missRunMax = Math.max(missRunMax, curMiss); } else curMiss = 0; }
  const missRunMsApprox = r3(missRunMax * (recs.length > 1 ? (recs.at(-1).ms - recs[0].ms) / (recs.length - 1) : 0), 1);

  // heading source lag
  const lag = recs.map(c => c.t - c.headingSourceT).filter(v => Number.isFinite(v));

  // Recompute report metrics exactly
  const laneDists = recs.map(c => c.distances[laneIdx]).filter(Number.isFinite);
  const teleports = [], heightJumps = [], wrongLane = [], reverse = [];
  for (let i = 1; i < recs.length; i++) {
    const p = recs[i - 1], c = recs[i];
    const dt = (c.ms - p.ms) / 1000;
    if (!(dt > 0)) continue;
    const spatial = Math.hypot(c.x - p.x, c.y - p.y, c.z - p.z);
    const limit = Math.max(0, p.speed, c.speed) * dt * TELEPORT_FACTOR + TELEPORT_MARGIN;
    if (spatial > limit) teleports.push(i);
    if (Math.abs(c.y - p.y) > HEIGHT_JUMP) heightJumps.push(i);
    if (c.progress < p.progress - 1e-6) reverse.push(i);
  }
  laneDists.forEach((d, i) => { if (d > LANE_TOL) wrongLane.push(i); });

  return {
    id: `${result.track.slice(0, 4)} L${result.lane}`,
    tracePath: result.tracePath,
    report: {
      frames: result.frames, rayMiss: result.rayMissFrames, headingLateral: result.headingLateralFrames,
      hMax: result.headingAngleDeg.max, hP99: result.headingAngleDeg.p99,
      laneMax: result.targetLaneDistance.max, dyMax: result.absDy.max,
      headingCount: result.headingAngleDeg.count,
    },
    recomputed: {
      frames: recs.length,
      rayMiss: missIdx.length,
      scriptLateralFrames: scriptLateralFrames,
      headingCount: angles.length,
      hDist: dist(angles),
      laneDist: dist(laneDists),
      dyDist: dist(dyAll),
      teleports: teleports.length, heightJumps: heightJumps.length,
      wrongLane: wrongLane.length, reverse: reverse.length,
    },
    heading: {
      framesOver45, runs: runInfo.length,
      maxRunInclusiveMs: runInfo[0]?.inclusiveMs ?? 0,
      runs300to500: runs300to500.length, runsOver500: runsOver500.length,
      topRuns: runInfo.slice(0, 4),
      scriptEvents: scriptEvents.slice(0, 3),
      skippedHeadingCount: skippedHeading.length,
      skippedExamples: skippedHeading.slice(0, 3),
    },
    rayMissDetail: {
      missFrames: missIdx.length,
      missPct: r3(missIdx.length / recs.length * 100, 1),
      longestMissRunFrames: missRunMax, longestMissRunMsApprox: missRunMsApprox,
      dyMiss: dist(dyMiss), dyHit: dist(dyHit),
      dyIntoMiss: dist(dyIntoMiss), dyOutOfMiss: dist(dyOutOfMiss),
      laneMiss: dist(laneMiss), laneHit: dist(laneHit),
      yMissRange: yMiss.length ? [r3(Math.min(...yMiss)), r3(Math.max(...yMiss))] : null,
      yHitRange: yHit.length ? [r3(Math.min(...yHit)), r3(Math.max(...yHit))] : null,
    },
    sourceLagMs: dist(lag.map(v => v * 1000)),
  };
}

let cache = new Map();
function await0(p) {
  if (!cache.has(p)) cache.set(p, fs.readFile(p, "utf8"));
  return cache.get(p);
}

const out = [];
for (const result of report.results) out.push(await analyzeCase(result));

// consistency checks
const mismatches = [];
for (const a of out) {
  if (a.report.frames !== a.recomputed.frames) mismatches.push(`${a.id}: frames`);
  if (a.report.rayMiss !== a.recomputed.rayMiss) mismatches.push(`${a.id}: rayMiss`);
  if (a.report.headingLateral !== a.recomputed.scriptLateralFrames) mismatches.push(`${a.id}: headingLateral`);
  if (a.report.headingCount !== a.recomputed.headingCount) mismatches.push(`${a.id}: headingCount`);
  if (a.report.hMax !== a.recomputed.hDist.max) mismatches.push(`${a.id}: hMax ${a.report.hMax} vs ${a.recomputed.hDist.max}`);
  if (a.report.laneMax !== a.recomputed.laneDist.max) mismatches.push(`${a.id}: laneMax`);
  if (a.report.dyMax !== a.recomputed.dyDist.max) mismatches.push(`${a.id}: dyMax`);
}

const summary = {
  cases: out.length,
  reportSummary: report.summary,
  mismatches,
  strictSingleFrameFails: out.filter(a => a.heading.framesOver45 > 0).map(a => `${a.id}:${a.heading.framesOver45}`),
  strictSingleFrameFailCount: out.filter(a => a.heading.framesOver45 > 0).length,
  sustained500Fails: out.filter(a => a.recomputed.scriptLateralFrames > 0).map(a => a.id),
  runs300to500Cases: out.filter(a => a.heading.runs300to500 > 0).map(a => `${a.id}:${a.heading.runs300to500}`),
  maxRunOverallMs: Math.max(...out.map(a => a.heading.maxRunInclusiveMs)),
  rayMissTotal: out.reduce((s, a) => s + a.recomputed.rayMiss, 0),
  rayMissPctMax: Math.max(...out.map(a => a.rayMissDetail.missPct)),
};
await fs.writeFile(path.join(ROOT, "audit-skeptic-report.json"), JSON.stringify({ summary, cases: out }, null, 2), "utf8");

console.log("=== SUMMARY ===");
console.log(JSON.stringify(summary, null, 2));
console.log("\n=== PER CASE (heading) ===");
for (const a of out) {
  console.log(`${a.id} f=${a.recomputed.frames} angle>45frames=${a.heading.framesOver45} runs=${a.heading.runs} maxRun=${a.heading.maxRunInclusiveMs}ms 300-500runs=${a.heading.runs300to500} >500runs=${a.heading.runsOver500} scriptLat=${a.recomputed.scriptLateralFrames} skipHeading=${a.heading.skippedHeadingCount} top=${JSON.stringify(a.heading.topRuns.slice(0, 2))}`);
}
console.log("\n=== PER CASE (rayMiss) ===");
for (const a of out) {
  const d = a.rayMissDetail;
  console.log(`${a.id} miss=${d.missFrames}/${a.recomputed.frames}(${d.missPct}%) longestRun=${d.longestMissRunFrames}f/${d.longestMissRunMsApprox}ms dyMissMax=${d.dyMiss.max} dyHitMax=${d.dyHit.max} dyInMax=${d.dyIntoMiss.max} dyOutMax=${d.dyOutOfMiss.max} laneMissMax=${d.laneMiss.max} laneHitMax=${d.laneHit.max} lagP99=${a.sourceLagMs.p99}ms`);
}
