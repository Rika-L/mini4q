const fs = require("node:fs");
const path = require("node:path");

const directory = process.argv[2];
if (!directory) {
  console.error("usage: node tools/e2e/analyze-yaw-stability.cjs <artifacts-dir>");
  process.exit(1);
}

function forwardFromQuaternion(quaternion) {
  const [x, y, z, w] = quaternion;
  const forwardX = 2 * (x * z + w * y);
  const forwardZ = 1 - 2 * (x * x + y * y);
  const length = Math.hypot(forwardX, forwardZ);
  return length > 1e-9 ? [forwardX / length, forwardZ / length] : [0, 1];
}

function angleDelta(from, to) {
  let delta = (to - from + Math.PI) % (Math.PI * 2);
  if (delta < 0) delta += Math.PI * 2;
  return delta - Math.PI;
}

function distribution(values) {
  const sorted = [...values].sort((left, right) => left - right);
  const quantile = (fraction) => sorted[Math.floor((sorted.length - 1) * fraction)] ?? 0;
  return {
    count: sorted.length,
    rms: Math.sqrt(values.reduce((sum, value) => sum + value * value, 0) / values.length),
    p95: quantile(0.95),
    p99: quantile(0.99),
    max: sorted.at(-1) ?? 0,
  };
}

const yawSteps = [];
const normalYawSteps = [];
const yawRates = [];
const progress = [];
for (let lane = 1; lane <= 5; lane++) {
  const lanePath = path.join(directory, `lane-${lane}.json`);
  if (!fs.existsSync(lanePath)) continue;
  const records = JSON.parse(fs.readFileSync(lanePath, "utf8"));
  progress.push(records.at(-1).progress - records[0].progress);
  for (let index = 1; index < records.length; index++) {
    const previous = records[index - 1];
    const current = records[index];
    const deltaMs = Math.max(4, current.ms - previous.ms);
    const previousForward = forwardFromQuaternion(previous.quaternion);
    const currentForward = forwardFromQuaternion(current.quaternion);
    const step = Math.abs(angleDelta(
      Math.atan2(previousForward[0], previousForward[1]),
      Math.atan2(currentForward[0], currentForward[1]),
    )) * 180 / Math.PI;
    if (step < 45) {
      yawSteps.push(step);
      if (deltaMs > 0) {
        yawRates.push(step * 1000 / deltaMs);
        if (deltaMs <= 20) normalYawSteps.push(step);
      }
    }
  }
}

const yaw = distribution(yawSteps);
const normalYaw = distribution(normalYawSteps.length ? normalYawSteps : yawSteps);
const rate = distribution(yawRates);
const result = {
  directory,
  meanProgress: progress.reduce((sum, value) => sum + value, 0) / progress.length,
  yawStepRmsDeg: yaw.rms,
  yawP95Deg: yaw.p95,
  yawP99Deg: yaw.p99,
  yawMaxDeg: normalYaw.max,
  overFiveDegFrames: normalYawSteps.filter((step) => step > 5).length,
  yawRateRmsDegPerSec: rate.rms,
  yawRateP95DegPerSec: rate.p95,
  yawRateP99DegPerSec: rate.p99,
  yawRateMaxDegPerSec: rate.max,
};
console.log(JSON.stringify(result, null, 2));

const passed = result.meanProgress >= 29.0 && result.yawStepRmsDeg <= 1.35 &&
  result.yawRateP95DegPerSec <= 360 && result.yawRateP99DegPerSec <= 520 &&
  result.yawRateMaxDegPerSec <= 1500;
if (!passed) process.exitCode = 1;
