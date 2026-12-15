# mini4qu · 迷你四驱车五轨赛道编辑器

一个基于网页的迷你四驱车五轨赛道设计工具。2D 拼接、3D 检查、难点标注，赛道保存在本机浏览器，无需账号。渲染内核由「江门四驱联盟」的官方画法移植为 TypeScript，零件尺寸、路面足迹与高度配色都与江门原版对齐。

## 功能

- **2D 编辑**：顺序对接或自由摆放，端口不分头尾，直道 / 弯道 / 坡道靠近即吸附；支持拖动、缩放、多点触控、撤销重做、多选与整体变换。
- **3D 检查**：同一份几何数据实时建模，可自由环绕查看立体交叉、坡道高度与换道器翻顶结构。
- **3D 小车模拟**：`/simulator` 使用浏览器赛道 111 作为默认赛道，也可选择已保存赛道；自由刚体小车支持五车道、换道器、跟随/车载视角与速度调节。
- **江门画法**：2D / Canvas / 图鉴统一使用江门四驱联盟 TypeScript 内核，逐车道足迹、高度配色、弯道 / 坡道 / 换道器形状与原版一致。
- **零件模型图鉴**：45 个五轨零件的 2D 平面图、江门画法 Canvas 与可环绕 3D 模型。
- **保存与导出**：赛道存到浏览器本地，支持草稿恢复、JSON 导入导出、带标注和统计的 PNG 导出，以及带赛道名的速度曲线 CSV 导出。
- **多起点赛道**：支持一条赛道上多个起点，成环判定与高度闭合按实际接合端口计算。

## 页面

| 路径 | 说明 |
| --- | --- |
| `/` | 首页，项目入口 |
| `/editor` | 赛道编辑器：2D / 3D / Canvas 三种视图 |
| `/simulator` | 3D 自由刚体小车模拟：111 默认赛道、已保存赛道、五车道与视角切换 |
| `/catalog` | 零件规范：五轨零件的尺寸、圈长与数据来源 |
| `/models` | 零件模型图鉴：45 个零件的 2D / 江门画法 / 3D 预览 |
| `/progress` | 开发进度：读取 `docs/iterations/` 的迭代日志并展示当前迭代号 |

## 快速开始

需要 Node.js 22 或更高版本，包管理器使用 pnpm。

```bash
pnpm install        # 安装依赖
pnpm dev            # 启动开发服务器，默认 http://localhost:3000
pnpm typecheck      # 类型检查
pnpm lint           # 代码规范检查
pnpm test           # 日常单元测试（Vitest，默认跳过 4 个超长物理回归，并发限 4）
pnpm test:stress    # 完整回归：包含全部 sim3d 长跑测试（约 5 分钟）
pnpm build          # 生产构建
pnpm start          # 启动生产服务
```

## 文档

- [赛道编辑器设计](docs/track-editor-design.md)
- [开发计划与进度](docs/development-plan.md)
- [迭代日志](docs/iterations/)：每次迭代都有一条记录，每 100 条拆成一个文件（`iterations-001-100.md` 等）；`/progress` 页面从这些日志读取进度。
- 调研资料：
  - [赛道规范来源](docs/research/track-spec-sources.md)
  - [Lane5 编辑器对标](docs/research/lane5-reference.md)
  - [2D 小车模拟方案](docs/research/simulation-approach.md)
  - [3D 小车模拟方案](docs/research/simulation-3d-approach.md)
  - [Canvas 渲染器迁移](docs/research/canvas-renderer-migration.md)

零件规范依据昆仑四驱「赛道数据库正式版 V2」（`src/core/catalog/kunlun-piece-data.json`，映射见 `kunlun-map.ts`）。

## 桌面应用

桌面端把 Next.js 静态导出（`out/`）交给 Electron 加载，渲染层与网页版完全一致。

```bash
pnpm desktop:build   # 静态导出到 out/
pnpm desktop:start   # 用 Electron 窗口打开 out/，本地验证
pnpm desktop:dist    # 构建并生成 Windows NSIS 安装包到 release/
pnpm test:electron   # Electron 路径解析单测
```

快速验证可跳过 NSIS 下载与压缩：`pnpm exec electron-builder --win --dir`，产物在 `release/win-unpacked/`。

### Tauri 共存方案

Tauri 壳在 `src-tauri/`，与 Electron 并存且共用同一份 `out/` 静态导出；需要 WebView2 运行时（Windows 11 已内置）。

```bash
pnpm desktop:build # 先生成 out/
pnpm tauri:dev     # Tauri 开发窗口
pnpm tauri:build   # 复用 out/，Rust 编译 + NSIS 安装包
```

本机没有安装 MSVC C++ 生成工具时，构建使用 Rust 自带链接器：`RUSTFLAGS="-C linker=rust-lld" pnpm tauri:build`。

## 技术栈

Next.js 16（App Router）+ React 19 + TypeScript、shadcn/ui、Tailwind CSS、Zustand、Canvas 2D、three.js / React Three Fiber、IndexedDB（Dexie），包管理使用 pnpm。

## 3D 小车模拟 E2E 门禁

下列脚本使用真实 Chrome 浏览器验证驾驶、物理与视角；先执行 `pnpm dev -- --port 3108`，再另开终端运行：

```bash
$env:SIM_E2E_BASE_URL='http://127.0.0.1:3108'   # PowerShell；bash 用 export
node tools/e2e/simulator-freebody-111.cjs                  # 五车道主门禁（用 SIM_BASE_URL 亦可）
node tools/e2e/simulator-body-turn.cjs                     # 0.5×/1×/2× 车身转弯稳定
node tools/e2e/simulator-camera-follow-alignment.cjs        # 跟随视角 0.5×/1×/2× 对齐稳定
node tools/e2e/simulator-camera-follow-lane-change.cjs     # 跟随视角换道防甩头
node tools/e2e/simulator-camera-onboard-alignment.cjs      # 车载视角过弯对齐
node tools/e2e/simulator-camera-onboard-lane-change.cjs    # 车载视角换道
node tools/e2e/simulator-camera-onboard-respawn.cjs        # 车载视角跌落重生对齐
node tools/e2e/simulator-camera-onboard-reset-align.cjs     # 车载视角切换后重置对齐
node tools/e2e/simulator-camera-mode-toggle.cjs            # 行驶中切换视角
node tools/e2e/simulator-camera-high-speed.cjs             # 高速跟随无 yaw 瞬移
node tools/e2e/simulator-lightning-changer.cjs             # 闪电换道器（默认跟随）
node tools/e2e/simulator-saved-track.cjs                   # 已保存赛道双视角
```

脚本启动时会校验 `window.__sim3dE2E.telemetryVersion === 2`；若失败说明浏览器指向旧 bundle 或其它工作树的服务，先确认端口与 dev server 源码。闪电换道器可用 `SIM_LIGHTNING_CAMERA_MODE=车载 SIM_LIGHTNING_CAMERA_MODE_ID=onboard` 测车载视角，`SIM_LIGHTNING_HIGH_TUNING=1` / `SIM_LIGHTNING_WEAK_TUNING=1` 测极端调校，`SIM_LIGHTNING_RATE=0.5|1|2` 测三档播放速率；已保存赛道可用 `SIM_SAVED_TRACK_RATE=0.5|1|2` 测三档播放速率。相机 yaw 门禁均按速率归一化，避免 2× 下正常过弯被误判为甩头。

车身转弯门禁可用 `SIM_BODY_TURN_HIGH_TUNING=1` 以最高速度/马达力复测三速率高速稳定性；调校参数滑块顺序见 `simulator-lightning-changer.cjs` 的注释。

## Git 规范

- 每个独立功能提交一次，不把多个功能混在一个提交里。
- 提交说明格式：`类型(范围): 说明`，说明用中文，例如 `feat(editor): 支持撤销与重做`。
- 常用类型：`feat` 新功能、`fix` 修复、`docs` 文档、`style` 样式、`refactor` 重构、`test` 测试、`chore` 工程配置。
- 每完成一次迭代，在 `docs/development-plan.md` 和 `docs/iterations/` 对应文件顶部各写一条日志记录。

## 依赖版本（2026-12-08）

| 用途 | 依赖 | 版本 |
| --- | --- | --- |
| 框架 | next / react | 16.5.1 / 19.3.1 |
| 界面 | shadcn/ui（base-nova 风格，neutral 配色）、tailwindcss | 4.24.1 / 4.3.5 |
| 状态 | zustand / immer / zundo | 5.1.0 / 11.2.14 / 2.3.0 |
| 数据校验 | zod | 4.6.7 |
| 本地存储 | dexie | 4.4.7 |
| 3D | three / @react-three/fiber / @react-three/drei | 0.187.0 / 9.8.2 / 10.7.9 |
| 测试 | vitest / @playwright/test | 5.1.2 / 1.65.2 |

TypeScript 保持 5.9：脚手架默认 5.x，6.0 是全新的原生版本，等框架官方支持后再升级。
