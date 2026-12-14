import path from "node:path";
import { fileURLToPath } from "node:url";
import { configDefaults, defineConfig } from "vitest/config";

const root = path.dirname(fileURLToPath(import.meta.url));

// 超长物理回归（每个 1～4 分钟、单测内跑数万次物理步进）默认不随日常全量执行，
// 避免占满 CPU 并拖慢迭代；用 SIM_STRESS=1 开启后与原先完全一致。
const stressTests = [
  "src/sim3d/all-tracks-extremes.test.ts",
  "src/sim3d/wall-contact-regression.test.ts",
  "src/sim3d/lightning-changer.test.ts",
  "src/sim3d/canyon-changer-regression.test.ts",
];

const stressMode = process.env.SIM_STRESS === "1";

/** 单元测试的路径别名与 tsconfig 保持一致，测试里可以直接引用 `@/` 开头的模块 */
export default defineConfig({
  resolve: {
    alias: { "@": path.resolve(root, "src") },
  },
  test: {
    // Electron 主进程用 node:test，单独由 test:electron 运行
    exclude: [
      ...configDefaults.exclude,
      "electron/**",
      "scripts/**",
      ...(stressMode ? [] : stressTests),
    ],
    // 限制并发，避免高核数机器被 worker 占满导致卡顿。
    maxWorkers: 4,
    testTimeout: 90000,
  },
});
