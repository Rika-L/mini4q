# 3D 小车模拟 · 独立刚体物理方案（v2）

> 修订日期：2026-12-10
> 工作树：`E:/mini4qu-sim3d`，分支 `research/sim-3d`
> 关联：[2D 模拟方案](simulation-approach.md)、[Lane5 调研](lane5-reference.md)、[设计文档](../track-editor-design.md) S15/S16。

## 修订说明

v1 曾建议复用 `feature/sim-2d` 的轨道约束内核并在 3D 上叠加表现层。该路线已被推翻，原因：

1. 用户明确 2D 与 3D 是两套独立体系，3D 有真实建模，模拟不能与 2D 绑定。
2. 轨道约束模型把车锁在预定义车道线上，浪费了 3D 场景已有的墙面、高度、法线与立体交叉，无法表达爬墙、翻滚、多车碰撞这些「3D 才有的感觉」。
3. `feature/sim-2d` 基于旧基线，复用会把 3D 演进拖回 2D 的接口与假设。

本版方案：**独立的 `src/sim3d/` 刚体物理模拟，使用开源物理引擎 Rapier，直接从江门同源 3D 场景生成碰撞体。2D 模拟若以后要做，另起独立模块，两者不共享物理与状态。**

## 1. 结论先行

- **物理引擎**：Rapier（`@dimforge/rapier3d-compat` 0.21.x）+ React Three Fiber 封装 `@react-three/rapier` v2（2.2.0）。项目当前 React 19.3 + Fiber 9.8，正好匹配 v2。
- **赛道碰撞**：从 `buildVisualScene()` 的 `KLVisualScene.faces` 提取路面与墙面，转成静态 trimesh collider；视觉保持高模，碰撞用简化网格。不改江门任何渲染代码。
- **车辆**：Rapier 自带的 `DynamicRayCastVehicleController`（从 Bullet `btRaycastVehicle` 移植）——一个动态刚体底盘 + 4 个射线轮，悬挂、引擎力、刹车、转向都用引擎现成 API；导轮用复合 collider 与墙真实接触。
- **飞出/翻滚/落地**：交给刚体物理自然产生，不再手写抛体公式或向心力阈值。这是「3D 模拟感觉不一样」的核心。
- **圈速与事件**：sensor collider 做 checkpoint，碰撞事件 + 离地检测做蹭墙/腾空/翻车，全部来自引擎回调。
- **回放**：固定步长、确定性模拟，录制每步刚体 transform；播放时插值，拖动进度条直接查表。

不手搓的部分：刚体积分、碰撞检测、射线悬挂、车辆接触、约束求解、CCD、确定性快照。我们只写「赛道几何 → 碰撞体」「车辆参数调校」「事件与圈速语义」「回放调度」这四层业务代码。

## 2. 开源库调研与选型

| 方案 | 2026 状态 | 静态 trimesh | R3F 集成 | 车辆支持 | 许可 | 结论 |
| --- | --- | --- | --- | --- | --- | --- |
| **Rapier + `@react-three/rapier`** | rapier 0.21.0 / r3-rapier 2.2.0 | 强，`colliders="trimesh"` / `<MeshCollider type="trimesh">` | 最佳，声明式 `Physics`/`RigidBody`/sensor/joint/事件 | 官方 `DynamicRayCastVehicleController` | Apache-2.0 / MIT | **首选** |
| cannon-es + `@react-three/cannon` | cannon-es 0.20.0 | 支持 `Trimesh` | 有 `useTrimesh`、`useRaycastVehicle`，跑在 Worker | `useRaycastVehicle` 现成、API 简单 | MIT | 备选：想最快复用现成车辆 hook |
| ammo.js（Bullet） | 社区维护 | `btBvhTriangleMeshShape` / GImpact | 无官方 R3F 封装，需自己桥接 | 经典 vehicle demo | zlib | 不推荐：API 底层、内存管理繁琐 |
| PhysX | PhysX 5.13 / ovphysx 0.8.1 | 支持 triangle mesh | 无 R3F 一等封装，需 WASM 桥接 | 原生 PhysX Vehicle | Apache-2.0（含例外） | 不推荐：浏览器集成成本最高 |

选择 Rapier 的决定性理由：

- 项目技术栈已匹配（React 19 + Fiber 9 → r3-rapier v2）。
- 赛道是静态复杂网格，trimesh 支持成熟；车体小、速度快，需要 CCD 与固定步长，Rapier 的 WASM 求解器更稳。
- Rapier 自带 raycast vehicle controller，不需要自己写悬挂与轮胎力。
- 确定性是设计目标，便于做可复现的回放与批量测试。

参考实现（可直接借鉴）：

- Rapier 官方车辆文档：<https://rapier.rs/docs/user_guides/javascript/vehicle_controller>
- `@react-three/rapier`：<https://github.com/pmndrs/react-three-rapier>
- Ecctrl（R3F + Rapier 车辆工具）：<https://github.com/pmndrs/ecctrl>
- threejs-car（R3F + Rapier joint 车辆）：<https://github.com/DJ-Laser/threejs-car>
- StreetRush（Three.js + Rapier 赛车，含圈速/检查点）：<https://github.com/Charlesqo/streetrush>

## 3. 架构

```mermaid
flowchart TB
    JSON[赛道 JSON] --> KERNEL[几何内核]
    KERNEL --> VISUAL[buildVisualScene<br/>KLVisualScene，只读]
    VISUAL --> COL[碰撞体构建器<br/>road/wall 面 → 简化 trimesh]
    COL --> PHYS[Rapier Physics<br/>固定步长 1/120 · CCD]
    TUNE[车辆调校参数] --> VEH[RaycastVehicle<br/>底盘刚体 + 4 射线轮 + 导轮]
    VEH --> PHYS
    PHYS --> EVENT[碰撞 / sensor / 离地事件]
    EVENT --> STORE[useSim3dStore<br/>圈速 · 事件 · 回放]
    STORE --> UI[控制条 · HUD · 调校面板]
    PHYS --> REC[transform 快照录制]
    REC --> PLAY[可拖动回放]
```

分层与边界：

- `src/sim3d/colliders.ts`：从 `KLVisualScene` 提取 `road`/`wall`/`base` 面，转 `BufferGeometry` + `TrimeshCollider`，按 `moduleId` 分组。只读场景，不改江门。
- `src/sim3d/vehicle.ts`：`useRapier()` 拿 `world`/`rapier`，创建并维护 `DynamicRayCastVehicleController`，暴露马达力、刹车、导轮等调校接口。
- `src/sim3d/events.ts`：checkpoint sensor、碰撞回调、离地/翻车判定，输出带 `pieceUid` 的事件。
- `src/sim3d/record.ts`：固定步长录制刚体 `position`/`rotation`，提供按时间插值与重放。
- `src/render3d/sim3d-scene.tsx`：在现有 `VisualScene` 的 `<Canvas>` 内挂 `<Physics>` 与车辆；给 `VisualScene` 增加可选的 `simulation` / `children` 插槽，不改动现有场景装配与取景逻辑。
- `src/state/sim3d-store.ts`：独立回放状态，不进入编辑器撤销历史。
- **与 2D 解耦**：`src/sim3d/**` 不 import `src/sim/**`；2D 模拟保留在另一分支，未来独立开发。

## 4. 赛道碰撞体

1. **过滤面类型**：只取 `face.type` 为 `road`、`wall`、`base`、`underside` 的面；排除 `drop-face`、`road-paint`、`seam-*`、标线与文字，避免把装饰面当碰撞面。
2. **坐标映射**：与 `buildVisualGeometry` 完全一致 `(KL.x × 0.01, KL.z × 0.01, KL.y × 0.01)`。
3. **简化**：碰撞网格按面抽稀（保留道路边界与墙面），目标 < 5000 三角面；视觉仍用原始高模。
4. **分组**：按 `moduleId` 建多个固定刚体 collider，碰撞事件可直接定位到零件。
5. **稳健性**：启用 CCD，`timeStep` 固定 `1/120`（必要时 `1/180`），禁止 `vary`；碰撞组过滤掉车轮射线与车体自身。

## 5. 车辆模型

- **底盘**：一个 dynamic `RigidBody`，cuboid collider 约 9 × 2 × 4 cm，密度按车重 90～150 g 设置，开启 CCD。
- **导轮**：底盘复合 collider 上挂 4 个 ball（半径约 1.2 cm），位置与高度可调。车过弯时导轮与墙真实接触、爬升和滑移，向心力不再用公式近似。
- **射线轮**：`DynamicRayCastVehicleController` 的 4 个轮，悬挂刚度高、行程短（四驱车几乎无悬挂），引擎力按马达/齿轮比换算，刹车按刹车海绵参数，转向固定为 0（车没有转向系统）。
- **调校参数**：马达力、齿轮比、车重、导轮位置/高度/摩擦、刹车、底盘间隙、恢复系数。每个参数标注来源等级 `[M]` 实测 / `[D]` 推导 / `[E]` 估计。
- **不手搓**：轮胎摩擦、悬挂阻尼、接触求解全部交给 Rapier；我们只映射四驱车的语义参数。

## 6. 相机与小车视角

模拟时提供三种相机模式，由 `SimCameraRig` 统一管理、互斥切换：

| 模式 | 行为 | 用途 |
| --- | --- | --- |
| 自由环绕 | 沿用现有 OrbitControls，可拖动 / 缩放 / 平移 | 观察整条赛道与难点件 |
| 第三人称跟随 | 平滑把 target 插值到车体位置，保留用户方位 / 俯角 / 距离 | 观察车身姿态与导轮贴墙 |
| **小车视角（车载）** | 相机绑定到底盘刚体，从车头位置沿前进方向看出去 | 四驱车贴地疾驰的第一人称感受 |

小车视角实现要点：

- 每帧从 Rapier 底盘刚体读取 `translation` / `rotation`：`camera.position = body.position + body.quaternion × localOffset`，`camera.quaternion = body.quaternion × lookOffset`。不做插值延迟，保证与车完全同步。
- 局部偏移取车头上方（约 9 cm 前方、6 cm 上方，按实际建模尺寸校准），近裁剪面降到 0.02 m，避免车壳挡住视线；必要时在车载模式下隐藏车体或只渲染导轮。
- FOV 随速度轻微放大（75° → 85°）增强速度感；可选轻微镜头抖动，强度可调并默认关闭。
- 进入小车视角时禁用 OrbitControls（`enabled=false`），退出时恢复进入前的相机位置、target 与 FOV。
- 切换入口放在模拟控制条与编辑器工具栏，移动端可用；仅在模拟启动时出现，停止模拟回到自由环绕。
- 小车视角与 `CameraRig` 的 `trackId` 赛道取景互不影响。

## 7. 飞出、翻滚与事件

- 车越过墙顶后成为自由刚体，重力、碰撞、弹跳、翻滚由引擎自然演化，落地后可与路面/地台再次碰撞。
- 事件来源：
  - **蹭墙**：wall collider 的 `onCollisionEnter` / 接触力阈值。
  - **腾空**：射线轮 `isInContact` 全为 false 且持续超过阈值。
  - **翻车**：车身 up 向量与重力夹角 > 120°。
  - **飞出**：离开赛道包围盒或落到地台。
- checkpoint sensor 记录圈数与分段用时；所有事件带 `pieceUid`，UI 可定位到具体零件。

## 8. 回放与性能

- 固定步长 + Rapier 确定性：录制每步（或每 2 步）刚体 transform，约 120 Hz；播放按时间插值，拖动进度条直接查表。
- 需要从头重算时，重置物理世界并按相同步长快进；同机结果可复现。
- WASM 异步初始化：`<Physics>` 必须包在 `<Suspense>` 内，首次进入 3D 模拟视图才加载，避免拖慢编辑器首屏。
- 多车：每车一个 vehicle controller，使用碰撞组避免车与车之外的噪声接触；几何与材质复用。

## 9. 分期实施

| 阶段 | 内容 | 验收标准 | 估算 |
| --- | --- | --- | --- |
| **P0 · 物理世界** | 引入 Rapier 依赖；赛道 trimesh collider；raycast vehicle 底盘与射线轮；车沿赛道跑起来；跟随相机 | 直道与坡道上小车受重力、与路面/墙真实接触，不穿模 | 4～6 人日 |
| **P1 · 导轮与事件** | 导轮复合 collider；碰撞/腾空/翻车事件；checkpoint 圈速；速度与圈速 HUD | 弯道由导轮贴墙导向，飞出/翻滚自然发生，事件定位到零件 | 5～8 人日 |
| **P1.5 · 小车视角** | 三模式相机切换；车载视角绑定底盘刚体、车头偏移与 FOV 随速度变化；与 OrbitControls 互斥并恢复原相机 | 模拟中可一键切到小车视角，相机与车完全同步、不穿模，退出后恢复用户视角 | 2～3 人日 |
| **P2 · 回放与调校** | transform 快照录制、进度条/倍速、调校面板、轨迹尾迹、多车对比 | 回放可拖动且可复现；调校参数影响趋势合理 | 6～10 人日 |
| **P3 · 进阶** | 电池衰减与马达发热、蒙特卡洛可靠性、AI 调校建议 | 批量测试可复现 | 10～15 人日 |

## 10. 验证方案

1. **单元测试**：面 → collider 的几何转换、坐标映射、调校参数边界、事件判定阈值。
2. **浏览器实测**：直道、90° 弯、坡道、断崖、彩虹换道器逐条跑；重点看贴墙、爬升、飞出、翻滚、落地是否符合 3D 空间直觉。小车视角需在弯道与坡道检查视线朝向、车壳遮挡与 FOV 变化。
3. **趋势校验**：同一赛道不同马达力/导轮摩擦的圈速排序合理；内道更快但更容易飞出。
4. **性能**：帧率 ≥ 50 fps；碰撞网格面数与物理步耗时可视化。
5. **铁律护栏**：江门渲染链路零改动；`visual-per-piece.test.ts` 46 零件一致性保持通过。
6. **不承诺**：绝对圈速与实车一致。Rapier 提供可信的物理求解，但四驱车的等效摩擦参数仍无权威实测值。

## 11. 风险与边界

| 风险 | 说明 | 应对 |
| --- | --- | --- |
| 碰撞网格面数过大 | 场景约 2.7 万面，直接做 trimesh 会拖慢 | 只取 road/wall/base 并抽稀，目标 < 5000 面 |
| 高速穿墙 | 车长 9 cm、速度可达数 m/s | CCD + 1/120 固定步长 |
| 悬挂不真实 | raycast vehicle 本是汽车模型，四驱车几乎无悬挂 | 悬挂刚度调高、行程调短，参数化暴露 |
| 彩虹拱顶接触 | 翻顶车道在拱内侧，trimesh 双面接触需验证 | P0 用单零件场景专项实测 |
| 小车视角穿模 | 车壳或墙面可能挡住镜头 | 近裁剪面降到 0.02 m，车头偏移校准，必要时车载模式隐藏车体 |
| 相机模式冲突 | 车载视角与 OrbitControls 同时写相机 | 模式互斥，进入禁用控制、退出恢复原相机状态 |
| WASM 首次加载 | compat 包体积较大，异步初始化 | Suspense + 按需进入模拟视图才加载 |
| 跨浏览器确定性 | WASM 浮点实现可能有微小差异 | 同机回放保证可复现，不承诺跨浏览器一致 |

## 12. 来源

- Rapier 车辆控制器：<https://rapier.rs/docs/user_guides/javascript/vehicle_controller>
- @react-three/rapier：<https://github.com/pmndrs/react-three-rapier>
- cannon-es / use-cannon（备选）：<https://github.com/pmndrs/use-cannon>
- Ecctrl：<https://github.com/pmndrs/ecctrl> · threejs-car：<https://github.com/DJ-Laser/threejs-car>
- StreetRush：<https://github.com/Charlesqo/streetrush>
- 项目内约束：README 铁律、`src/render3d/visual-geometry.ts`、`src/jiangmen/adapter.ts`
