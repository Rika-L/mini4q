import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    ".next-tauri/**",
    "out/**",
    "build/**",
    "release/**",
    "release-slim/**",
    "src-tauri/target/**",
    "next-env.d.ts",
  ]),
  {
    // Electron 主进程、构建与 E2E 脚本运行在 Node CommonJS 环境
    files: ["electron/**/*.cjs", "scripts/**/*.cjs", "tools/**/*.cjs"],
    rules: {
      "@typescript-eslint/no-require-imports": "off",
    },
  },
]);

export default eslintConfig;
