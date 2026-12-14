<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

<!-- BEGIN:test-strategy -->

## 测试运行约定

- 日常功能迭代只跑相关测试，不要默认跑全量：
  `pnpm exec vitest related <改动文件>` 或 `pnpm exec vitest run <目录/文件>`。
- `pnpm test` 是日常全量：已限制并发（`maxWorkers: 4`），并默认跳过 4 个超长 sim3d 物理回归（单次 1～4 分钟、占满 CPU）。
- 交付前或需要完整物理回归时才跑 `pnpm test:stress`（等价于设置 `SIM_STRESS=1` 后跑全量），耗时约 5 分钟。
- 不要去掉 `vitest.config.mts` 里的 `maxWorkers` 限制；高核数机器默认开满 worker 会导致 CPU 满载与测试互相抢资源。

<!-- END:test-strategy -->
