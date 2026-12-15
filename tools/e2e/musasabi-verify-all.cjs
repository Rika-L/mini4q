// One-shot reproducibility gate for the Musasabi Changer's 100% fidelity.
// Runs the deterministic checks in order and fails fast on any regression.
const { spawnSync } = require("node:child_process");
const path = require("node:path");

const ROOT = path.join(__dirname, "..", "..");
const vitestBin = path.join(path.dirname(require.resolve("vitest/package.json")), "vitest.mjs");
const env = process.env.SIM_BASE_URL
  ? { ...process.env }
  : { ...process.env, SIM_BASE_URL: "http://127.0.0.1:3101" };
const checks = [
  { name: "顶点坐标 vs 官方逐列扫描", cmd: process.execPath, args: ["tools/e2e/verify-geometry.cjs"] },
  { name: "严格审计：顶点落在对应坡道黑线区间（防车道线误判）", cmd: process.execPath, args: ["tools/e2e/musasabi-strict-audit.cjs"] },
  { name: "整条边线逐列贴合官方轮廓（防顶点间插值偏离）", cmd: process.execPath, args: ["tools/e2e/musasabi-edge-scan.cjs"] },
  { name: "顶点原生像素贴合官方黑边", cmd: process.execPath, args: ["tools/e2e/musasabi-raw-pixel-lock.cjs"] },
  { name: "footprints 生成零漂移", cmd: process.execPath, args: ["tools/generate-musasabi-footprint.cjs"] },
  { name: "核心 / 江门 / 渲染定向测试", cmd: process.execPath, args: [vitestBin, "run",
      "src/core/catalog/musasabi-spec.test.ts",
      "src/core/geom/sample-musasabi.test.ts",
      "src/jiangmen/musasabi-geometry.test.ts",
      "src/jiangmen/musasabi-3d-elevation.test.ts",
      "src/jiangmen/ramp-visual.test.ts",
      "src/jiangmen/render-lock.test.ts"] },
  { name: "2D 渲染 ⊆ 官方多边形", cmd: process.execPath, args: ["tools/e2e/musasabi-render-vs-official.cjs"] },
  { name: "官方多边形 ⊆ 2D 渲染（反向覆盖）", cmd: process.execPath, args: ["tools/e2e/musasabi-coverage.cjs"] },
  { name: "official B2 two-half rendered fit", cmd: process.execPath, args: ["tools/e2e/musasabi-pixel-mirror.cjs"] },
  { name: "飞行物理 / 镜像 / 速度窗口 / 完整旅程", cmd: process.execPath, args: [vitestBin, "run",
      "src/sim3d/musasabi-flight.test.ts",
      "src/sim3d/musasabi-jump.test.ts",
      "src/sim3d/musasabi-flipped-jump.test.ts",
      "src/sim3d/musasabi-traverse.test.ts",
      "src/sim3d/musasabi-journey.test.ts",
      "src/sim3d/musasabi-speed-window.test.ts",
      "src/sim3d/musasabi-airborne-attitude.test.ts"] },
];

let failed = 0;
for (const check of checks) {
  process.stdout.write(`\n=== ${check.name} ===\n`);
  const result = spawnSync(check.cmd, check.args, { cwd: ROOT, stdio: "inherit", env });
  if (result.error || result.status !== 0) {
    process.stdout.write(`[FAIL] ${check.name} (exit ${result.status})\n`);
    failed++;
  } else {
    process.stdout.write(`[OK] ${check.name}\n`);
  }
}

process.stdout.write(`\n=== 结果: ${checks.length - failed}/${checks.length} 通过 ===\n`);
if (failed > 0) process.exitCode = 1;
