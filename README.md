# mini4qu · 迷你四驱车五轨赛道编辑器

网页版迷你四驱车赛道设计师：2D 编辑、3D 预览、保存 2D 图片、赛道保存与读取、难点说明，支持桌面与移动端浏览器。

- 设计文档：[docs/track-editor-design.md](docs/track-editor-design.md)
- 零件规范依据：[Mini4WD Online Track Editor](https://mini4wd-track-editor.pimentoso.com/)
- 外部规范调研：[docs/research/track-spec-sources.md](docs/research/track-spec-sources.md)（来源清单与可用于校准的数据）
- 对标产品调研：[docs/research/lane5-reference.md](docs/research/lane5-reference.md)（Lane5 编辑器的界面、零件数据、差距与路线；原始数据在 `docs/research/data/`）
- 2D 小车模拟方案调研：[docs/research/simulation-approach.md](docs/research/simulation-approach.md)（轨道约束模型、物理分层、渲染方案与分期实施建议）

技术栈：Next.js（App Router）+ React + TypeScript、shadcn/ui、Tailwind CSS、Zustand、Canvas 2D、three.js / React Three Fiber、IndexedDB（Dexie），包管理使用 pnpm。

网站页面：

- `/` 首页：项目入口
- `/progress` 开发进度：构建时读取本文件的「开发计划」
- `/catalog` 零件规范：展示五轨零件的尺寸、圈长与数据来源
- `/models` 零件模型图鉴：平铺展示每个零件的 2D 平面图与等轴测立体图（Canvas 2D），支持类别 / 名称筛选；点击进入 `/models/[id]` 查看 2D 平面图、昆仑画法 Canvas（支持自由视角）以及参数、高度剖面与来源说明。three.js 模型预览尚未完善，图鉴页暂时禁用并以 WIP 占位
- `/editor` 赛道编辑器：2D / 3D / Canvas 三种视图并列切换。2D 画布直接运行昆仑四驱的 `drawTrack2D`（机械转换为 ES 模块，经适配层接入），逐车道足迹、高度配色、弯道/坡道/换道器形状与昆仑编辑器一致，模块库缩略图也改用昆仑 `drawTrack2DPreview`；仍保留我们的相机、拖动/缩放/吸附、难点标注、选中与水印。2D 画布支持拖动、滚轮缩放、双指捏合；3D 预览由同一份几何数据建模，支持鼠标 / 单指 360° 环绕、滚轮 / 双指缩放、右键 / 双指平移；Canvas 视图直接运行昆仑四驱的 Canvas 引擎（机械转换为 ES 模块，经适配层接入；不依赖 WebGL），默认固定视角自动完整显示整条赛道，可切换自由视角（拖动旋转、滚轮/双指缩放、右键/双指平移、一键重置），带地台、选中高亮与难点标注，配色跟随编辑器的高度色/家族色切换（家族色恢复昆仑原版取色）；绘制经 rAF 合并、固定视角离屏缓存与拖动简化场景优化，交互流畅；零件尺寸严格取自昆仑数据库（宽 59 cm，90° 弯道端口位移 60.5 cm）；保存到浏览器本地、草稿恢复、文件导入导出、导出 PNG；模块库（快捷栏 + 更多 / 桌面面板）、选中、顺旋逆旋、镜像、弯道转向三态、撤销重做、清空，键盘 Delete / Ctrl+Z / Ctrl+Shift+Z / Esc；删除后原位置留空、后续模块不自动补位，画布不显示转角标记；一次只拖动一个模块、后面的模块留在原位，可吸附到其他模块的端口，默认按路面高度连续渐变着色（带图例），可切换家族色，画布不绘制模块间连接线，未闭合状态只在底部状态栏提示，闭合按端口是否成环判断（有且仅有一个环）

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
- [x] S9. 3D 预览（基础）：场景与相机，直道、弯道、坡道、横坡、波浪道的立体模型
- [x] S10. 3D 预览（进阶）：换道、断崖、立体起伏、旋转类模块
- [ ] S11. 移动端完善：手势、安全区、性能优化
- [ ] S12. 测试与部署：几何单元测试、移动端视口测试、构建与上线
- [ ] S13. 后端与账号：云端保存赛道、分享链接、三轨支持
- [ ] S14. 对标 Lane5 · 编辑器增强：零件序列列表与拖拽排序、预设赛道，用 Lane5 的数据校准零件目录（转向三态、配对提示、自由摆放已提前完成）
- [ ] S15. 简化物理模拟：赛车调校参数，逐段速度、弯道飞出、跳跃落地、刹车余量、圈速
- [ ] S16. 模拟回放：模拟过程中在赛道上显示车辆位置、速度曲线、飞出位置
- [ ] S17. 进阶：AI 调校建议、多车对比、可靠性测试
- [ ] S20. 修复彩虹换道器：连续圆拱、共用车道边界、浅紫渐变与贴地车道
- [x] S19. 3D 建模重建（对标昆仑四驱赛道设计师）：车道带 + 矮墙 + 白色墙顶线 + 外侧底座，高度调色板配色，深蓝背景与地台，3D 难点标注，彩虹换道器高拱
- [x] S18. 零件模型图鉴：全部零件的 2D / 3D 平铺预览、筛选、详情页参数与高度剖面
- [x] S21. Canvas 视图接入昆仑引擎：机械转换解包模块为本工程 ES 模块，适配层负责拼接位姿、端口与高度规则，关闭昆仑编辑器专用 UI；保留 three.js 自由环绕
- [x] S22. 零件目录对齐昆仑五轨数据库：仅保留昆仑有的 45 个模块，名称、高度剖面与零件对应关系取自昆仑；移除自造零件与其配对校验规则
- [x] S23. 坡道反接与 90° 快捷旋转：同一块昆仑坡度模块正接上坡、反接下坡；工具栏新增 ±90° 旋转与「反接」按钮，旋转只改朝向，方向始终从起点逐段实时计算
- [x] S24. 零件目录严格对齐昆仑：45 个五轨模块的占地、端口位移、中心线/圈长、高度剖面全部从昆仑数据库生成；2D/3D 与 Canvas 共用同一尺寸基准，修复彩虹换道器车道中心偏移
- [x] S25. Canvas 昆仑画法自由视角：开关切换到自由视角，支持单指/左键拖动旋转、滚轮/双指缩放、右键/双指平移与重置，固定视角仍自动适应整条赛道
- [x] S26. 零件图鉴单模型预览：详情页加入昆仑画法 Canvas 预览与自由视角开关，与 2D 平面图并排对照；three.js WebGL 预览尚未完善，暂时禁用并显示 WIP 占位
- [x] S27. Canvas 绘制性能优化：指针事件合并到 requestAnimationFrame、指针坐标用缓存矩形换算避免回流、固定视角离屏缓存、自由视角拖动时用简化场景（2.7 万面降到千级）并在静止后恢复完整精绘；拖动单帧从约 307 ms 降到约 52 ms
- [x] S28. 2D 编辑器直接复用昆仑 2D 绘图：画布与模块库缩略图都改调昆仑 `drawTrack2D` / `drawTrack2DPreview`，逐车道足迹、高度配色、接缝盖片与起跑线由昆仑代码生成；适配层共用昆仑求解，保留编辑器相机、交互与难点标注
- [x] S29. 恢复 2D 高度色：绘制时临时接管昆仑取色函数并给每个模块补世界基准高度，平路按全局海拔连续渐变、坡道沿行进方向渐变，与右侧图例一致；起跑线彩虹与断崖红色保留昆仑原样，家族色模式不受影响
- [x] S30. 昆仑画法 Canvas 统一高度色：在 `tools/import-kunlun.cjs` 补丁中给昆仑取色模块暴露可注入的全局海拔取色钩子，`buildKunlunVisual` 构建场景时注入项目高度色；补偿只取「入口实际海拔 − 零件基准」的正差值，避免瀑布坡（`originZ=450`）被重复加基准从 900 mm 的紫色档起色，还原为 450→0 的下坡渐变，与 2D 编辑器高度色一致；起跑线与断崖保留昆仑语义色
- [x] S31. 图鉴列表页改用昆仑 Canvas：卡片右格从自绘等轴测投影改为昆仑画法 `drawTrack3D`（深蓝背景、地台、高度色路面），与详情页同源；用轻量静态组件 + 按 `defId` 缓存场景，45 张卡片共 90 个 Canvas 全部为 2D，无 WebGL，首屏约 0.55 s
- [x] S32. Canvas 视图支持配色切换：高度色保持项目全局海拔着色，家族色不再注入高度色钩子，恢复昆仑原版取色（米白平路 + 家族色难点件）；切换时重建昆仑场景并清离屏缓存
- [x] S33. 抽出统一渲染器适配层：`TrackRenderer` 同时服务 2D 与 Canvas，昆仑解包模块、字符串补丁与取色钩子全部封在昆仑适配器内；TS 移植版入口先复用昆仑输出，默认昆仑、行为零变化
- [x] S34. 增加渲染器切换按钮：编辑器工具栏新增「昆仑引擎 / TS 移植版」，选择存浏览器本地、不进赛道 JSON；2D、Canvas 与导出 PNG 共用同一选择，切换时重建场景并清缓存
- [x] S35. 提取自有足迹数据：一次性导出 45 个零件的逐车道足迹到 `src/core/catalog/footprints.json`（坐标精度 0.001 昆仑单位，约 0.8 MB），配类型化入口与覆盖测试，作为 TS 移植版的数据资产
- [x] S36. TS 移植数据层：把昆仑 45 个完整目录定义导出为可读数据资产，`track-database-colors.js` 逐行改写成 TS，取色函数对 45 个零件 × 11 个高度 × 5 个段内位置与原版逐点一致
- [x] S37. TS 移植几何求解：用 TS 重写昆仑 `track-geometry` 的 spatial 分支（端口续接、车道偏移、足迹替换、连接判定与闭合状态），45 个零件单模型与复杂赛道逐字段对比均与昆仑一致
- [x] S38. TS 移植场景构建：用 TS 重写 `track-scene`，45 个零件与复杂赛道的面、线、标注、颜色、边界和 `previewYaw` 与昆仑逐字段一致；TS 移植版渲染器改用 TS 几何与场景构建，绘制仍复用昆仑 Canvas 画法，默认昆仑引擎不受影响
- [x] S39. 渲染性能指示器：Canvas 视图右上角显示场景构建耗时、本帧绘制耗时、60 帧均值与 P95、实测帧率与面数，随渲染器切换更新；独立 store 采样，不影响赛道状态
- [x] S40. 优化场景构建算法：`mix()` 缓存十六进制色的 RGB 三元组，去掉每次插值的逐通道 `parseInt`/`map`；`findCrossingZones` 把 moduleId 字符串键改为数值索引对，消除配对循环里数十万次字符串拼接。复杂赛道场景构建 108→45 ms，45 零件 150→120 ms；逐字段对比测试保证输出与昆仑一致
- [x] S41. 优化几何求解算法：路径插值按 `{x,y}` / `{z}` 两种固定结构直接构造字段，替代逐点 `Object.keys` + `Object.fromEntries` 反射；连接配对用 `Map<id, module>` 替代 O(n) 线性查找，消除超长赛道的 O(n²) 隐患；逐字段对比一致
- [x] S42. 全量验证：benchmark 中位数对比（复杂赛道 141.77→44.06 ms，约 3.2 倍；45 零件 166.62→142.40 ms），213 项测试、类型检查、lint、生产构建全部通过；昆仑原版渲染器与默认效果零改动
- [x] S43. 全局性能监视器：帧率口径改为 rAF 相邻帧的真实间隔（原先由绘制耗时反推，静止时数据冻结），全局采样器节流 250 ms 批量上报；监视器移到编辑器根层级画布左上角，2D/3D/Canvas 视图全程可见并支持折叠展开；构建/绘制/面数标注来源视图，跨视图显示 `--`；2D 画布也计入绘制耗时与累计重绘次数，可直接确认切换渲染器触发了重绘
- [x] S44. 统一 2D 与 Canvas 坐标系到昆仑原生：撤销上一版全局 y 镜像（它翻转了彩虹换道器等非对称零件手性），并把 2D 相机 `worldToScreen`/`screenToWorld`/`panCamera` 与昆仑绘制 transform 一并改为 y 向下，与昆仑 2D/3D 原生方向一致；两视图赛道朝向与零件手性统一，点击/拖拽命中经浏览器实测正确
- [x] S45. 2D 高度色按昆仑视觉高度场着色：模块入口世界海拔加上相对入口的局部高度；横坡件的标准平面足迹按昆仑 3D 场景的 `visualBank` 重建为整体倾斜平面（高度只随行进方向变化，同一倾斜截面内外侧同高），坡道沿行进方向渐变，起跑线与断崖保持昆仑语义色
- [x] S46. 2D 平面图使用标准足迹：横坡直道/弯道在昆仑数据库里存的是三维倾斜面的俯视投影，图鉴 2D 预览、模块库缩略图与编辑器 2D 画布统一改用官方平面图的标准包络（直道矩形、弯道 90° 圆弧）；3D / Canvas 保持昆仑原始倾斜几何
- [x] S47. Canvas 横坡高度色对齐整体倾斜平面：昆仑引擎补丁与 TS 移植版都改为按 `visualBank` 变换后的真实网格高度取色，不再按数据库横向建模高度形成内外侧色带；家族色仍保持昆仑原版
- [x] S48. 修复 Canvas 场景构建采样触发的 React 渲染期更新警告：`measurePrepare` 改为只计时并返回样本，性能 store 写入移到 `useEffect`，性能监视器指标仍正常更新
- [x] S49. 修复局域网 HTTP 下导入赛道失败：导入文件改用 `createId()` 生成赛道 id，不再依赖非安全上下文不可用的 `crypto.randomUUID`
- [x] S50. 整条赛道旋转 ±90°：工具栏新增「整体顺/逆90°」，绕起点旋转所有顺序拼接模块与自由摆放模块，保持相对关系并自动重新取景，可撤销
- [x] S51. 编辑工具栏重做：按「历史 / 整体 / 选中模块」分组，所有按钮带可见文字与快捷键提示，消除纯图标歧义
- [x] S52. 2D 画布右键菜单：右键模块即可选中并旋转 ±15°/±90°、镜像、反接坡道、切换弯道转向或删除，点击外部 / Esc 关闭
- [x] S53. 模块编辑快捷键：Q/E 顺逆旋 15°、Shift+Q/E 顺逆旋 90°、F 镜像、R 反接；原有 Delete/Ctrl+Z/Ctrl+S/Esc 保留
- [x] S54. 3D 难点标注改用 Sprite + CanvasTexture：移除 drei `Html` 创建的 DOM portal，修复赛道/标注变化时 React 渲染期同步卸载 root 与 `removeChild` 节点不存在错误
- [x] S55. 桌面打包（静态导出）：`BUILD_TARGET=desktop` 开关启用 `output: 'export'` 并关闭 Cache Components / Partial Prefetching，详情页补 `dynamicParams = false`，52 个页面全部预渲染
- [x] S56. 桌面打包（Electron 壳）：`mini4qu://local` 安全协议加载 `out/`，`.html` 回退与目录穿越防护，单实例、窗口位置记忆、外链拦截，6 项路径单测
- [x] S57. 桌面打包（安装包）：electron-builder NSIS x64 配置与 `desktop:build` / `desktop:start` / `desktop:dist` 跨平台脚本，产出免安装目录版与 Windows 安装包
- [x] S58. 绘制层 TypeScript 化：严格按原 Canvas 绘制器的写法逐行移植 2D 底图与 3D 预览，包含折线简化、逐车道渐变、起跑线裁剪、接缝盖片、路印、遮挡排序、断崖切线与难点标注避让；绘制逻辑不再依赖任何外部引擎
- [x] S59. 渲染器改名江门四驱联盟：统一 2D / Canvas / 图鉴 / 性能监视器的名称与渲染器 id，移除旧渲染器切换，仅保留单一 TypeScript 内核
- [x] S60. 移除昆仑解包引擎：删除 `src/kunlun/` 与导入脚本，目录数据、适配器、类型与绘制器全部迁入 `src/jiangmen/`，工程不再引用外部引擎代码
- [x] S61. 回滚并重新机械翻译：从原 `canvas-renderer.js` 逐行生成 2D 绘制器，保留原函数、参数、控制流与导出，所有高度色注入留在适配层；同赛道同视角像素对比仅剩起跑线文字附近 417 像素差异（字体栅格化）
- [x] S62. - [x] S62. 内置原创赛道：四条赛道平面闭合、无重叠，覆盖除彩虹桥与断崖外的全部难点模块；附自有渲染预览图，只读、复制后可编辑
- [x] S63. 精简桌面包体：网页依赖改为 `devDependencies`，打包配置排除 `node_modules`，`app.asar` 从 352 MB 降到 12 KB，安装包从 204 MB 降到约 118 MB
- [x] S64. 新增 120cm 起点：组件库与快捷栏增加 120cm 起点，2D / Canvas / 3D 均复用起跑线与五车道语义色，可作为赛道首件

## Git 规范

- 每个独立功能提交一次，不把多个功能混在一个提交里。
- 提交说明格式：`类型(范围): 说明`，说明用中文。例如 `feat(editor): 支持撤销与重做`。
- 常用类型：`feat` 新功能、`fix` 修复、`docs` 文档、`style` 界面样式、`refactor` 重构、`test` 测试、`chore` 工程配置。
- 每完成一步，更新上面的计划勾选。

## 桌面应用

桌面端把 Next.js 静态导出（`out/`）交给 Electron 加载，渲染层与网页版完全一致。先执行一次静态导出，网页开发流程不受影响。打包配置直接复用本地 `node_modules/electron/dist` 并关闭原生依赖重建，避免构建时再次联网下载 Electron。

打包配置显式排除 `node_modules`，因此 `app.asar` 只有约 12 KB，只包含 Electron 壳代码，不包含 Next / React / three.js 等仅在构建期需要的包。Windows NSIS 安装包从 204 MB 降到约 118 MB，产物在 `release/`。

若 `pnpm install` 后 `node_modules/electron/dist` 消失，用国内镜像恢复运行时：`ELECTRON_MIRROR=https://npmmirror.com/mirrors/electron/ node node_modules/electron/install.js`。

```bash
pnpm desktop:build   # 静态导出到 out/
pnpm desktop:start   # 用 Electron 窗口打开 out/，本地验证
pnpm desktop:dist    # 构建并生成 Windows NSIS 安装包到 release/
pnpm test:electron   # Electron 路径解析单测
```

快速验证可跳过 NSIS 下载与压缩：`pnpm exec electron-builder --win --dir`，产物在 `release/win-unpacked/`。首次安装依赖若官方源不可达，可设 `ELECTRON_MIRROR=https://npmmirror.com/mirrors/electron/`；electron-builder 工具链用 `ELECTRON_BUILDER_BINARIES_MIRROR=https://npmmirror.com/mirrors/electron-builder-binaries/`。未签名安装包首次运行会触发 SmartScreen 提示。

### Tauri 共存方案

Tauri 壳在 `src-tauri/`，与 Electron 并存且共用同一份 `out/` 静态导出；Electron 的配置、脚本和产物均不受影响。需要 WebView2 运行时（Windows 11 已内置）。

```bash
pnpm desktop:build # 先生成 out/
pnpm tauri:dev     # Tauri 开发窗口
pnpm tauri:build   # 复用 out/，Rust 编译 + NSIS 安装包
```

本机没有安装 MSVC C++ 生成工具，构建时使用 Rust 自带链接器：`RUSTFLAGS="-C linker=rust-lld" pnpm tauri:build`。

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
