# mini4qu · 迷你四驱车五轨赛道编辑器

网页版迷你四驱车赛道设计师：2D 编辑、3D 预览、保存 2D 图片、赛道保存与读取、难点说明，支持桌面与移动端浏览器。

- 设计文档：[docs/track-editor-design.md](docs/track-editor-design.md)
- 零件规范依据：[Mini4WD Online Track Editor](https://mini4wd-track-editor.pimentoso.com/)
- 外部规范调研：[docs/research/track-spec-sources.md](docs/research/track-spec-sources.md)（来源清单与可用于校准的数据）
- 对标产品调研：[docs/research/lane5-reference.md](docs/research/lane5-reference.md)（Lane5 编辑器的界面、零件数据、差距与路线；原始数据在 `docs/research/data/`）

技术栈：Next.js（App Router）+ React + TypeScript、shadcn/ui、Tailwind CSS、Zustand、Canvas 2D、three.js / React Three Fiber、IndexedDB（Dexie），包管理使用 pnpm。

网站页面：

- `/` 首页：项目入口
- `/progress` 开发进度：构建时读取本文件的「开发计划」
- `/catalog` 零件规范：展示五轨零件的尺寸、圈长与数据来源
- `/editor` 赛道编辑器：2D 画布，支持拖动、滚轮缩放、双指捏合；保存到浏览器本地、草稿恢复、文件导入导出、导出 PNG；模块库（快捷栏 + 更多 / 桌面面板）、选中、顺旋逆旋、镜像、弯道转向三态、撤销重做、清空，键盘 Delete / Ctrl+Z / Ctrl+Shift+Z / Esc；模块可拖动并吸附到其他模块的端口，默认按路面高度连续渐变着色（带渐变图例，任意高度各不同，叠坡可辨），坡道按高度渐变（上坡升高、下坡降低），可切换家族色，画布不绘制模块间连接线，未闭合状态只在底部状态栏提示，闭合按端口是否成环判断（有且仅有一个环）

## 开发计划

每完成一步就在这里勾选。步骤按「每一步都能独立运行、独立提交」划分，步内每个独立功能单独提交一次。

- [x] S0. 仓库与计划：初始化 Git，写入设计文档与本计划
- [x] S1. 项目脚手架：创建 Next.js 工程，接入 shadcn/ui，安装依赖，保证构建通过
- [x] S2. 数据模型与零件目录：赛道 JSON 的类型与校验，五轨零件规范数据
- [x] S3. 几何内核：模块摆放、闭合检测、高度校验、重叠检测、统计
- [x] S4. 2D 渲染器：网格、模块与车道线绘制、缩放与平移
- [x] S5. 编辑交互：添加、选中、删除、顺旋逆旋、清空、撤销重做，快捷栏与「更多」抽屉；弯道转向三态与零件配对提示；自由拖动与端口吸附、按高度着色与图例、模块信息卡片
- [x] S6. 难点说明：画布上带引线的模块名称标注，自动放在赛道外侧并避让，开关式
- [x] S7. 保存与读取：浏览器本地数据库，保存按钮（Ctrl+S），已保存赛道列表（载入、重命名、删除），草稿自动保存与恢复，刷新后回到上次赛道，文件导入导出
- [x] S8. 保存图片：导出带水印与统计信息的 PNG，手机端调用系统分享
- [ ] S9. 3D 预览（基础）：场景与相机，直道、弯道、坡道、横坡、波浪道的立体模型
- [ ] S10. 3D 预览（进阶）：换道、断崖、立体起伏、旋转类模块
- [ ] S11. 移动端完善：手势、安全区、性能优化
- [ ] S12. 测试与部署：几何单元测试、移动端视口测试、构建与上线
- [ ] S13. 后端与账号：云端保存赛道、分享链接、三轨支持
- [ ] S14. 对标 Lane5 · 编辑器增强：零件序列列表与拖拽排序、预设赛道，用 Lane5 的数据校准零件目录（转向三态、配对提示、自由摆放已提前完成）
- [ ] S15. 简化物理模拟：赛车调校参数，逐段速度、弯道飞出、跳跃落地、刹车余量、圈速
- [ ] S16. 模拟回放：模拟过程中在赛道上显示车辆位置、速度曲线、飞出位置
- [ ] S17. 进阶：AI 调校建议、多车对比、可靠性测试

## Git 规范

- 每个独立功能提交一次，不把多个功能混在一个提交里。
- 提交说明格式：`类型(范围): 说明`，说明用中文。例如 `feat(editor): 支持撤销与重做`。
- 常用类型：`feat` 新功能、`fix` 修复、`docs` 文档、`style` 界面样式、`refactor` 重构、`test` 测试、`chore` 工程配置。
- 每完成一步，更新上面的计划勾选。

## 本地开发

需要 Node.js 22 或更高版本，包管理器使用 pnpm。

```bash
pnpm install        # 安装依赖
pnpm dev            # 启动开发服务器，默认 http://localhost:3000
pnpm typecheck      # 类型检查
pnpm lint           # 代码规范检查
pnpm test           # 单元测试（Vitest）
pnpm build          # 生产构建
pnpm start          # 启动生产服务
```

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

TypeScript 保持 5.9：脚手架默认使用 5.x，7.0 是全新的原生版本，等框架官方支持后再升级。
