# 3D 小车模拟 · 研究方案

> 调研日期：2026-12-10
> 工作树：`E:/mini4qu-sim3d`，分支 `research/sim-3d`（基于 main `c9de7ac`）
> 关联：[2D 模拟方案](simulation-approach.md)、[Lane5 调研](lane5-reference.md)、[设计文档](../track-editor-design.md) S15/S16。

## 1. 结论先行

推荐方案：**复用「轨道约束」纯 TS 物理内核，在江门 Canvas 同源 3D 场景上叠加小车表现层**。不改 `src/jiangmen/**`、不改 `draw-3d.ts`、不改现有场景几何；3D 侧只新增小车、事件标记、跟随相机与回放控制。

理由有三点：

1. 迷你四驱车没有转向执行器，横向位置由导轮与墙的被动约束决定。用弧长 `s` + 车道号的轨道约束模型已经能稳定表达加速、坡度、弯道飞出与圈速；自由刚体反而会在 59 cm 宽、带拱壁的五轨车道里穿墙和抖动。
2. 项目已有未合并的 2D 模拟实现（`feature/sim-2d` 分支），物理与回放状态都可直接复用；3D 的增量集中在「位置映射 + 姿态 + 相机」，不需要重做物理。
3. 昆仑难点件（彩虹换道器、横坡、断崖）的几何本身是近似值，Lane5 也标注 `isApprox`。没有实车标定数据，首期追求「空间关系正确、趋势正确」比追求绝对圈速更可信。

不建议首期采用的两条路：

- **全 3D 刚体 / 6DOF（Rapier 或自研）**：需要碰撞体、接触求解与参数标定，成本高；和现有「场景只读、表现层叠加」的铁律冲突。可作为 P3 出界后翻滚的表现层，不作为主模型。
- **纯动画（无物理）**：小车能沿赛道跑，但没有圈速、飞出位置与调校差异，工程价值低。

## 2. 现状盘点：可复用的资产与阻塞点

### 2.1 已有 2D 模拟实现（未合并分支）

`feature/sim-2d`（最后提交 `17ed858`，2026-12-09，基于 merge-base `06ab3f9`）包含：

| 文件 | 内容 |
| --- | --- |
| `src/sim/types.ts` | `SimParams`、`PathNode`、`LanePath`、`SimFrame`、`SimResult`、`SimEvent` |
| `src/sim/path.ts` | 按弧长串联逐车道采样点，`nodeAt()` 插值，曲率与横坡 |
| `src/sim/simulate.ts` | 480 Hz 固定步长积分；纵向驱动力−阻力−坡度，横向 `v²κ` vs 导轮约束；蹭墙/飞出/停车事件、`frameAt()` |
| `src/state/sim-store.ts` | 独立于编辑器的回放 store：`time/rate/lane/params/playing/showCar` |
| `src/components/editor/sim-controls.tsx`、`sim-tuning.tsx` | 播放控制条、车道选择、调校面板 |
| `src/render2d/sim-overlay.ts`、`sim-events.ts` | 2D 小车叠加绘制与事件标记 |

物理口径：终速约 6 m/s、等效侧向约束 2.5 g、每 4 步记一帧（约 120 Hz）、单圈最多 120 s。所有参数标注为 `[E]` 估计值，只保证趋势。

**两个阻塞点必须先处理：**

1. `src/sim/path.ts` 依赖 `drawnLanePath()`，该函数在当前主干的 `src/jiangmen/adapter.ts` 中已不存在。替代方案：直接用主干仍导出的 `buildTrackLayout(layout).lanes[lane].segments`（其点为昆仑单位）配合 `CM_TO_UNITS` 重建车道线，实现放在 `src/sim/` 内，不触碰江门代码。
2. 该分支基于旧基线，包含旧首页、旧 2D/3D 实现，且早于 R60 口径统一、分界线修复和 3D 同源化。**不能整分支 cherry-pick**；只移植 `src/sim/**` 与必要的 UI 片段，并在当前主干接口上适配。

### 2.2 当前 3D 渲染链路（决定叠加方式）

编辑器 3D 视图实际链路是：

```text
editor-shell
  → EditorVisualScene
  → buildVisualScene(layout, colorMode)      // 江门同源 KLVisualScene，带 WeakMap 缓存
  → VisualScene
  → buildVisualGeometry(scene)               // 逐面转顶点色 BufferGeometry
  → <VisualMesh> meshBasicMaterial toneMapped={false} + OrbitControls
```

`src/render3d/track-scene.tsx` 与 `geometry.ts`（`HEIGHT_SCALE = 2`）是旧简化建模，已不在编辑器主链路中，**新功能不要接它**。

坐标与单位换算（必须严格一致）：

| 层 | 平面 | 高度 |
| --- | --- | --- |
| 核心/模拟 | cm | mm |
| 江门 KL | 1 cm = `CM_TO_UNITS` = 1.2 单位 | 1 mm = `MM_TO_UNITS` = 0.12 单位 |
| three.js 世界 | `x_cm × 0.012` | `z_mm × 0.0012` |

`VisualScene` 的映射是 `(KL.x × 0.01, KL.z × 0.01, KL.y × 0.01)`，y 不取负，与 Canvas 3D 同向。

## 3. 候选方案对比

| 方案 | 做法 | 优点 | 局限 | 结论 |
| --- | --- | --- | --- | --- |
| A. 轨道约束内核 + 3D 表现层 | 复用 `src/sim`，小车的空间位姿由同源车道线与物理帧共同决定 | 数值稳定、改动小、与 2D 完全同步、不碰铁律 | 飞出/翻滚姿态是表现层近似，不是刚体求解 | **推荐首期** |
| B. 3D 刚体模拟 | Rapier/自研 6DOF，车轮、导轮、墙都做碰撞体 | 翻滚、弹跳更真实 | 需要碰撞体与实车标定；窄车道易穿墙；与场景只读约束冲突 | 仅 P3 出界表现可选 |
| C. 纯动画 | 按固定速度沿中心线插值播放 | 最快 | 无圈速、飞出、调校差异 | 不采用 |

## 4. 推荐架构

```mermaid
flowchart TB
    JSON[赛道 JSON] --> LAYOUT[核心几何内核 TrackLayout]
    SETUP[调校参数] --> SIM[纯 TS 物理内核 src/sim<br/>480 Hz 固定步长]
    LAYOUT --> LANES[buildTrackLayout().lanes<br/>逐车道点，江门单位]
    LANES --> PATH[车道路径构建器<br/>弧长参数化 / 曲率 / 切线]
    PATH --> SIM
    SIM --> RESULT[SimResult<br/>frames + events + lapTime]
    RESULT --> STORE[useSimStore<br/>time / rate / lane / params]
    STORE --> O2[2D 叠加层]
    STORE --> O3[3D 小车表现层]
    LAYOUT --> VISUAL[buildVisualScene<br/>KLVisualScene，只读]
    VISUAL --> GEO[buildVisualGeometry<br/>three.js 网格]
    VISUAL -.同源车道点.-> ADAPT[位姿适配器<br/>位置 + 三维切线 + 路面法线]
    ADAPT --> O3
    GEO --> VIEW[VisualScene / EditorVisualScene]
    O3 --> VIEW
```

分层原则：

- `src/sim/` 仍是纯 TypeScript，不依赖 React / Canvas / three.js。
- `src/render3d/sim-car.tsx`（新）只读取 `SimFrame` 与同源车道点，输出小车 group 的 `position` 与 `quaternion`，不修改 `visual-geometry.ts` 的场景网格。
- `useSimStore` 继续独立；回放帧不进入编辑器撤销历史。

## 5. 3D 专属关键技术点

### 5.1 「物理高度」与「视觉高度」分离

这是 3D 模拟最容易出错的地方。现有 2D 模拟的 `z` 来自核心采样剖面（mm），用于坡度计算；但江门场景的路面高度来自 `buildVisualScene` 的逐面几何，横坡件经过 `visualBank` 变换、彩虹换道器有拱顶车道。直接用核心 `z` 摆放小车，会在横坡和拱桥上浮空或沉入路面。

处理方式：

- 物理继续用核心剖面的 `z`（坡度、向心力），不改公式。
- 表现层新增 `visualPoint`：从 `buildTrackLayout(layout).lanes[lane].segments` 取同源车道点，按 frame 的进度插值得到 `(x_KL, y_KL, z_KL)`。这与 `buildVisualScene` 用的是同一个 solved layout，天然贴合可见路面。
- 换算到 three.js：`world = (x_KL × 0.01, z_KL × 0.01, y_KL × 0.01)`。
- `SimFrame` 扩展可选字段：`roll`（横坡）、`tangent: [x,y,z]`（三维切线）、`normal: [x,y,z]`（路面法线）、`airborne`（是否腾空）、`visualZ`（视觉高度，mm）。旧 2D 字段保持兼容。

### 5.2 姿态：由车道线自身决定，不用 2D heading 硬套

- **前进方向**：取相邻视觉车道点的差分（含高度），得到三维切线 `T`。2D 的 `heading` 只用于画布旋转，不能表达拱桥翻顶。
- **路面法线**：由 `T` 与车道横向向量叉乘得到 `N`，横坡角自动包含在内。
- **旋转**：用 `THREE.Matrix4.makeBasis(right, up, -T)` 构造 `Quaternion`，或 `setFromUnitVectors` + 切线朝向组合。彩虹换道器的翻顶车道会自然倒置，贴地车道保持正立。
- **弯道半径/曲率**：仍用内核 `physicsHeading` 差分（分支已修复重叠段误报），不因 3D 切线改变。

### 5.3 小车模型与事件表现

- 程序化几何即可：车体约 9 × 4 × 2 cm 的盒体、4 个轮、2 个导轮、可选刹车海绵；用 `meshBasicMaterial` 平涂或轻量 `meshStandardMaterial` 以与场景区分，不引入外部 glTF。
- 车体根节点接收 `position + quaternion`；轮子作为子节点，可后续加转动动画。
- 阴影用半透明椭圆贴地，随离地高度缩小/淡出；场景灯光以平涂为主，不依赖动态阴影。
- 事件表现：蹭墙时车体轻微侧倾并闪边；`offtrack` 后按事件速度做短抛体弧线 + 旋转，落到地面或下一处路面；停车事件画一个静止标记。这些是 P1 的表现层逻辑，不冒充物理结果。

### 5.4 相机

- 三种模式：**自由环绕**（沿用现有 OrbitControls）、**跟随**（平滑把 `controls.target` lerp 到小车位置，保留用户当前的方位/俯角/距离）、**全景锁定**。
- 实现为独立的 `SimCameraRig` 组件放在 `<Canvas>` 内，用 `useFrame` 更新相机与 target；不修改现有 `CameraRig` 的 `trackId` 取景逻辑。回放开始时保存用户相机，停止时恢复。
- 移动端跟随时避免与双指平移冲突，提供显式开关。

### 5.5 回放调度与性能

- 整圈预计算为约 120 Hz 的帧数组；rAF 中按 `time × rate` 调 `frameAt()` 插值。
- **不在每帧 `setState`**：`useFrame` 直接改小车 group 的 ref；UI 时间/速度显示节流到约 10 Hz，避免 React 重渲染整个 3D 场景。
- 赛道、调校参数或车道变化 → 结果失效并重算（P0 同步计算，P2 再考虑 `requestIdleCallback` / Worker）。
- 回放期间编辑拖拽自动暂停；导入/载入/新建赛道清空模拟结果。
- 2D 与 3D 共享同一 `SimFrame`，切换视图不重置时间；导出 PNG 是否含小车沿用 2D 叠加层的开关。

## 6. 分期实施

| 阶段 | 内容 | 验收标准 | 估算 |
| --- | --- | --- | --- |
| **P0 · 贴轨回放** | 移植 `src/sim/**`；用当前 `lanes` 接口替代 `drawnLanePath`；3D 小车 mesh + 位置/朝向映射；共享 sim store 与控制条 | 直道、坡道、彩虹换道器三条赛道上小车贴轨跑完一圈，2D/3D 位置一致 | 4～6 人日 |
| **P1 · 姿态与事件** | 三维切线/路面法线姿态、横坡侧倾、腾空弧线、事件标记、相机跟随、速度与圈速 HUD | 横坡倾斜、拱顶翻顶、断崖飞出在 3D 下空间表现正确；帧率 ≥ 50 fps | 5～8 人日 |
| **P2 · 物理增强** | 跳跃/落地/反弹、底盘净空、刹车余量、调校面板、速度曲线、参数来源标注 | 输出形态接近 Lane5；失败可定位到零件+车道；趋势校验通过 | 8～12 人日 |
| **P3 · 进阶** | 多车对比、蒙特卡洛可靠性、电池衰减与马达发热；出界翻滚可选局部刚体 | 可靠性测试可复现 | 10～15 人日 |

默认建议按 P0 → P1 推进；P2 是否需要，取决于对「工程预测」还是「可视化演示」的定位。

## 7. 验证方案

1. **单元测试**：单位换算（cm/mm → KL → world）、车道路径连续性、`frameAt()` 插值、三维切线与法线一致性、横坡/彩虹逐车道贴图点断言。
2. **回归赛道**：固定 7 条基线——直道、90° 弯、上下坡、龙背、断崖、彩虹换道器、横坡弯道；锁定帧序列与事件，参数改动后逐项对比。
3. **浏览器实测**：用 `localhost:<port>`（不是 `127.0.0.1`）打开编辑器 3D 视图，逐赛道观察贴轨、换道、拱顶、飞出、相机跟随；同时读取 dev server 的 stderr 确认无 React / Next 警告。
4. **铁律护栏**：`src/render3d/visual-per-piece.test.ts` 的 46 零件 Canvas/three.js 一致性必须保持通过；江门渲染链路零改动。
5. **不承诺**：绝对圈速与真实赛道一致。没有实车标定数据，任何精确性宣称都不可信。

## 8. 风险与边界

| 风险 | 说明 | 应对 |
| --- | --- | --- |
| 旧模拟分支与当前主干冲突 | 分支基于 `06ab3f9`，早于 R60、3D 同源与分界线修复 | 只移植纯 TS 内核，不整分支合并；以当前 `lanes` 接口重建路径 |
| 视觉高度与物理高度不一致 | 横坡、拱桥的可见路面 ≠ 核心剖面 | 物理/表现双高度，表现取同源车道点 |
| 每帧 React 重渲染拖慢 3D | sim store 的 `time` 每帧变化会触发消费者更新 | `useFrame` 改 ref，UI 节流 10 Hz |
| 相机跟随与 OrbitControls 冲突 | 两个系统同时写 target | 独立 `SimCameraRig`，模式互斥，回放结束恢复用户相机 |
| 飞出姿态不是刚体解 | 抛体弧线是表现层近似 | UI 明确标注为估计，不用于精确调校结论 |
| 赛道未闭合 | 车跑到无下游端口 | 路径构建检测断口，回放到此暂停并提示 |

## 9. 来源

- 2D 模拟实现调研：[simulation-approach.md](simulation-approach.md)
- Lane5 功能与零件数据：[lane5-reference.md](lane5-reference.md)
- 项目 3D 同源约定与铁律：[../track-editor-design.md](../track-editor-design.md)、项目 README
- 仓库内代码：`src/render3d/visual-scene.tsx`、`src/render3d/visual-geometry.ts`、`src/jiangmen/adapter.ts`、`feature/sim-2d:src/sim/**`
