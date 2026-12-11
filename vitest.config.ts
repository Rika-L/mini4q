import path from "node:path";
import { configDefaults, defineConfig } from "vitest/config";

/** 单元测试的路径别名与 tsconfig 保持一致，测试里可以直接引用 `@/` 开头的模块 */
export default defineConfig({
  resolve: {
    alias: { "@": path.resolve(__dirname, "src") },
  },
  test: {
    // Electron 主进程用 node:test，单独由 test:electron 运行
    exclude: [...configDefaults.exclude, "electron/**", "scripts/**"],
    testTimeout: 90000,
  },
});
