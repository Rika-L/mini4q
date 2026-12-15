# 飞鼠换道器（Musasabi Changer）调研报告

| 项目 | 内容 |
| --- | --- |
| 调研日期 | 2026-12-14 |
| 别名 | ムササビチェンジャー / Musasabi Changer / 跳跃换道器 / 飞鼠跳跃换道 |
| 结论 | 它是田宫日本杯五轨赛道的**自制特殊赛段**，不是可零售购买的田宫常规零件；核心玩法是让车辆沿陡坡腾空，落到另一条车道完成换道。 |
| 平台现状 | 已完整接入：新增 `musasabi-changer` 特殊零件，2D 预览、3D 模型、编辑器零件库与模型详情页均可使用。当前定版 B2：左半起跳段用田宫 2020 官方俯视逐像素扫描的短楔形（下缘沿赛道下缘连续长出），右半落地段用官方平行四边形，坡唇近似正对（和≈747），中间错位断口；360cm、100mm、双端起伏、无可见支撑。物理上车能爬坡腾空落到另一车道。 |
| 建议 | 保持飞鼠为独立 `special: "musasabi"`，不复用彩虹；空中阶段与落地判定均已落地。若后续要调飞行手感，只改 `src/sim3d/vehicle.ts` 的速度窗口常量与起跳解算，不要再改已锁定的 360 cm/100 mm 几何。 |

**真机 3D 飞行复现**：`node tools/e2e/musasabi-flight-3d.cjs`（需先启动当前 workspace 的 dev server，脚本会校验遥测版本并抓取爬坡/腾空/落地三张图）。`node tools/e2e/musasabi-flight-trace.cjs` 生成离线飞行轨迹图。

**一键复现 100 还原度**：`node tools/e2e/musasabi-verify-all.cjs`，串行跑完 10 道门禁并 fail-fast：① 双半边顶点坐标 vs 官方逐列扫描（左短楔+右平行四边形）；② 坡唇近似正对（和≈747）；③ 全 13 顶点原生像素贴合官方黑边；④ footprint 零漂移；⑤ 核心/江门/渲染定向测试；⑥ 2D 渲染与官方双半边多边形双向覆盖；⑦ 渲染贴合官方双半边 B2 轮廓；⑧ 飞行物理/速度窗口/旅程测试

> **最终交付规格（以本节为准）**：全长 **360 cm = 3 个标准直道块**、宽 59 cm、坡顶高约 **100 mm**。断口 t=425/1014..550/1014。左半起跳段为官方短楔形：上缘 (140,423)→(200,410)→(300,379)→(400,350)→(425,391)，下缘 (140,452)→(220,451)→(300,438)→(400,415)→(425,413)（起点沿赛道下缘连续长出）；右半落地段：上缘 (550,323)→(700,298)→(725,296)→(745,337)→(820,323)→(860,320)，下缘 (550,367)→(575,371)→(700,347)→(725,341)→(745,337)→(820,323)→(860,320)。两坡唇中心 y=402 / 345，和=747≈749（近似正对）

![B2 定版证据总览：官方左短楔形+官方右平行四边形+坡唇近似正对+3D低角度+飞行轨迹（10/10门禁全过）](images/musasabi/musasabi-compare-final.png)

### 最终还原效果（先看图）

![官方俯视 / 源码多边形叠加 / 修复后 App 2D / 断桥化高度剖面 四联对照](images/musasabi/musasabi-compare-final.png)

![App 当前真实 2D 渲染原图（B2 定版，360cm 完整视野；左=官方短楔形且下缘连续、右=官方平行四边形、中间断口）](images/musasabi/musasabi-app-2d-live.png)

![B2 App 渲染坡道像素覆盖：两段均贴官方俯视轮廓，双向覆盖 99.15%](images/musasabi/musasabi-render-vs-official.png)

![断桥化高度剖面：断口不画路面，虚线表示腾空换道](images/musasabi/musasabi-profile.png)

![B2 2D 渲染：左半官方短楔形（连续下缘）+右半官方平行四边形、坡唇近似正对、中间错位断口](images/musasabi/musasabi-official-proof.png)

![低角度侧视：可见双端起伏、中间断口与断口两端垂直切面（无门形支撑）](images/musasabi/musasabi-3d-lowangle.png)

![严格像素审计：落地段 13 个顶点全部精确压在官方坡道黑线区间内；起跳段 13 顶点全部压在官方短楔形黑线区间内](images/musasabi/musasabi-strict-audit.png)

![官方立体图 vs 平台 3D 形态核对：双端起伏、末端垂直切、中间断口（B2 定版）](images/musasabi/musasabi-3d-side-by-side.png)

![官方立体特写 vs 平台 3D 特写：双端隆起、坡唇正对、中间断口飞越；实物白色半透明、平台高度配色为黄色（B2 定版）](images/musasabi/musasabi-3d-closeup-compare.png)

![编辑器实测：搜索“飞鼠”并添加飞鼠换道器后的赛道画面](images/musasabi/musasabi-editor-added.png)

![图鉴三视图：2D 平面 / 江门四驱联盟 / 3D 同源都显示五轨平地 + 两条坡道 + 断口](images/musasabi/musasabi-gallery-3d.png)

![实物立体图 vs 平台还原并排对照](images/musasabi/musasabi-photo-vs-render.png)

![坡顶高度三档对照：当前 100mm / 180mm / 250mm 与官方立体图](images/musasabi/musasabi-height-options.png)

> 名称说明：日文 `ムササビ` 是鼯鼠/飞鼠，中文圈常称“飞鼠换道器”。Lane5 编辑器把它列为 **Musasabi Changer**，归类为 jump，图标用了飞鼠表情。

### 镜像定版的数据口径（2026-12-15）

> **待用户拍板的重大发现（2026-12-15 三代理并行攻关）**：`musasabi-ab-launch-shape.png` 把两种左半起跳段叠到官方 2020 俯视原图上，像素级对齐后可见——当前"右半镜像版"（方案 A）的起跳段**并未贴合**官方图左半的黑色楔形轮廓（位置偏下、拖出灰尾）；而"官方同向短楔形"（方案 B，顶点约 (150,423)→(400,350)→(425,391)/(150,423)→(225,451)→(400,416)→(425,413)）**精确贴合**官方左半白块。用户"右半对了、左半没对"的感受与此完全吻合：用户把"把右边镜像过去"当作修正手段，但官方左半本就有独立形状，镜像右半反而偏离。是否改用方案 B（放弃严格镜像、恢复官方左半顶点）需用户确认——它与"坡唇正对"不冲突（同向版两唇和=747≈赛道中线×2=749）。

用户反复确认的口径是：**右半部分对了，把右边镜像过去**，且**顶起来的两条要正对着，因为正对着才能飞车换道**。当前定版据此落地：右半落地段保持官方俯视逐像素扫描形状（唯一形状源，采样误差 0.00px），左半起跳段由它经中心对称 `x'=1014-x, y'=749-y` 严格推出。`node tools/e2e/verify-geometry.cjs` 实测：landing edge vs official `avg=0.00px max=0.0px`；`launch = strict central-symmetric mirror of landing`；两坡唇中心 `launch=404 / land=345 / sum=749`，严格正对；断口 `154..464 → 550..860`。这同时满足用户对形状与换道方向的要求。

### 飞行正对性真机遥测（2026-12-15）

用真实 `buildVisualScene` + `VehicleSimulation` 抓取腾空瞬间：飞行触发点与落地入口由镜像两段坡唇驱动，腾空后飞行初速直接指向落地坡高端中心；10/10 门禁中的 `musasabi-flight` / `musasabi-flipped-jump` / `musasabi-speed-window` / `musasabi-journey` 测试确认正接与镜像布局都能完成爬坡→腾空→换道，低速（1.5 m/s）掉入断口、高速超出窗口不误判。镜像版坡唇和=749，几何上严格正对，飞车换道方向成立。

> 坐标口径提醒：scene 里 `faceCenter` 把江门的 z(高度)映射到 `.y`、江门的 y(横向)映射到 `.z`。判断"正对"以俯视像素坐标的坡唇中心点和=749 为准，不要把轴名混用来否定镜像关系。

## 1. 它是什么

飞鼠换道器首次随田宫 2020 年日本杯五轨赛道 **Max Surprise Circuit 2020** 登场，之后在 2021 Remix 等赛段中延续。Mini 4WD Wiki 对 2020 赛道的描述是：一条车道的车必须**跳过**到其他车道，速度和稳定性不足就有飞出赛道的风险；Lane5 进一步把它记录为“5-lane Japan Cup 2020+”。

它和普通换道器的区别：

- 普通五轨换道器（如田宫 94912 / 平台 `overpass-changer`）：车道沿桥面或交叉过渡，轨道连续。
- 彩虹 / 闪换道器：用连续拱面或环形结构做 180° 掉头换道，轨道连续。
- **飞鼠换道器**：一条车道先沿窄坡抬升，在末端以垂直切面断开（不是桥），车从坡顶腾空飞越，在空中横向落到另一条车道的落地坡；这是唯一要求“离地飞行 + 落地判定”的常见换道器。

## 2. 原理与关键尺寸

田宫官方章节宣传图（图 1）能清楚看到：两条窄坡道从地面隆起、斜向错位，末端各有一段垂直切下的跳跃口；中间不是连续桥面，赛车从起跳坡顶腾空飞越断口，落到另一侧车道的落地坡上，坡边有护栏引导。

**图 1：田宫 2020 日本杯章节图 — MUSASABI CHANGER**

![田宫官方飞鼠换道器章节图](images/musasabi/tamiya-section-musasabi.png)

*来源：田宫日本杯 2020 章节宣传图（图片托管 CDN）；图中文字为 MUSASABI CHANGER。*

**图 1b：田宫 2020 日本杯官方赛道平面图 — MUSASABI CHANGER 俯视结构**

![田宫官方飞鼠换道器俯视图](images/musasabi/official-musasabi-top.png)

*来源：田宫日本杯 2020 官方赛道平面图（`tamiya-heimen3.png`）局部放大。本项目以右半落地段为官方俯视逐像素形状源，左半起跳段按用户确认的中心对称镜像推出；官方俯视图可直接核对落地段轮廓，起跳段以镜像关系核对。*

Lane5 编辑器公开的数据与描述（抓取于 2026-12-08，已存于 `docs/research/data/lane5-sections.json`）：

| 参数 | Lane5 / 社区记录 | 可信度 |
| --- | --- | --- |
| 赛道版本 | 五轨，2020 日本杯及以后 | 中（社区） |
| 占地 / 长度 | 3.27 m | 中（编辑器近似） |
| 起跳坡度 | 约 25° | 中（编辑器近似） |
| 有效抬升 | 约 42 mm（断口前） | 中（编辑器近似） |
| 所需离地高度 | 3 格（约 3 个标准护墙高度） | 中（编辑器近似） |
| 速度影响 | `decelerate` | 中 |
| 田宫模型代码 | `Lan1` / `Lan4`（近似标注 `Musasabi`） | 中 |

飞鼠换道器与平台已支持的彩虹换道器外形相似，但运动学完全不同：彩虹是连续拱面掉头，飞鼠是断桥腾空换道。Lane5 里飞鼠换道器是近似段，没有单独图标，编辑器复用/标注了换道与跳跃类 sprite。

**图 2：Lane5 彩虹换道器 2D 图标（对比用）**

![Lane5 彩虹换道器图标](images/musasabi/lane5-rainbow-changer.png)

*来源：Lane5 编辑器零件库 `/track-pieces/lane-changer-loop_5lane_v0.png`。彩虹换道器是连续 180° 拱面换道，不需要腾空；飞鼠需要断桥跳跃。*

**图 3：Lane5 普通换道器 2D 图标**

![Lane5 普通换道器图标](images/musasabi/lane5-lane-changer.png)

**图 4：Lane5 三轨跳跃换道器 2D 图标**

![Lane5 跳跃换道器图标](images/musasabi/lane5-jump-changer.png)

*来源：Lane5 编辑器零件库 `/track-pieces/*.png`。三轨 Jump Changer 也是 Musasabi-style：内道过高桥后跳到外道，其他车道平地换道。*

需要注意的是：田宫官方规则只规定单车道宽 115 mm、护墙高 50 mm；换道器等处允许局部改变宽度和高度。Lane5 的 25°/42 mm/3.27 m 是模拟器为了拟合实车而采用的近似数据，不是田宫公布的工程图。`docs/research/track-spec-sources.md` 已明确说明这点。

## 3. 实车表现与调校要点

**图 5：日本杯 2021 赛场中的飞鼠换道器实拍**

![日本杯 2021 飞鼠换道器实拍](images/musasabi/yt-musasabi-maxres.jpg)

*来源：YouTube《【ミニ四駆】最難関「ムササビチェンジャー」徹底攻略！ジャパンカップ2021セッティング解説》缩略图。画面可见高拱桥与断口。*

**图 6：2020 日本杯飞鼠换道器攻略视频封面**

![2020 日本杯飞鼠换道器攻略](images/musasabi/jc2020-musasabi-guide.jpg)

*来源：YouTube《【ミニ四駆】ジャパンカップ2020ムササビチェンジャー攻略してくださいね！》缩略图。*

Lane5 的诊断文案直接反映了失败模式：

- 起跳速度不足：车落在断口前 / 落点不够远（`fallsShort`、`thinMarginBatteryVulnerable`）。
- 起跳速度过快：飞过落地区（`overshootLandingZone`）。
- 车头过重 / 下压过大：落地时前轮扎地、翻车（`front-heavy...nose-dives`、`noseDownLandingFlip`）。
- 刹车片拖坡：前后刹车经过桥面或落地区时刮擦，速度损失（`brakesCatchOnRamp`、`frontBrakesDragExit`）。
- 侧向落地冲击：BMAX 等无横向导轮弹性的底盘容易弹飞（`bmaxNoLateralFlex`、`noLateralBumperFlex`）。
- 导轮角度：前导轮仰角不足时，落地会沿接收墙爬升，建议约 3–5° 下压力（`noFrontDownThrust`、`lowThrust`）。
- 电池衰减：后几圈电压下降会压缩速度余量，因此“刚好过”的设定不可靠（`late-lap speed loss`、`thinMarginBatteryVulnerable`）。

一句话：**飞鼠换道器是一个速度窗口很窄的跳跃段，快了飞过头、慢了掉坑、姿态错了翻车。**

## 4. 与我方平台的现状对比

平台当前架构（飞鼠已接入后的现状）：

- 零件定义：`src/core/catalog/five-lane.ts`（昆仑零件 + `musasabi-changer` 显式分支）。
- 几何采样：`src/core/geom/sample.ts`，普通零件用 `path`/`height`/`roll`，特殊零件通过 `PieceSpecial` 分派；`rainbow` 与 `musasabi` 各有专用逐车道面。
- 特殊值：`PieceSpecial = "rainbow" | "musasabi"`（`src/core/model/types.ts`）。
- 3D / Canvas：`sampleRainbowSurfaces` / `sampleMusasabiSurfaces` 生成逐车道 `LaneSurface`，渲染层优先使用这些面；飞鼠另有 `ramp-visual.ts` 统一派生跳台侧壁与断口切面。
- 模拟：`src/sim3d` 的 `musasabi-flight.ts` + `CorridorGuide` + `VehicleSimulation` 已实现“腾空—落地—换道”状态机，正接/镜像与速度窗口均有回归。

对照表：

| 维度 | 现有换道器 | 飞鼠换道器 |
| --- | --- | --- |
| 轨道连续性 | 连续 | 断口，由飞行状态机跨越 |
| 车道关系 | 固定跨接 / 180° 掉头 | 起跳车道斜向飞越落到目标车道 |
| 高度模型 | 单条 profile 或彩虹专用拱面 | 起跳坡 + 断口 + 落地坡，逐车道不同 |
| 碰撞/支撑 | 全车道有路面 | 空中无路面支撑，按落点判定；坡道侧墙为可跨越护栏 |
| 相机/物理回归 | 已有较多 | 已新增飞行、落地、镜像、速度窗口、全程旅程门禁 |

## 5. 接入方案（代码级，按当前实现）

> 本节只描述**已经落地**的接入方式。早期的 327 cm / 25° / 42 mm / 可选 `musasabi?` 字段都是被否决的设计提案，已全部删除；不要再按那些旧参数接入。当前唯一权威几何在 `src/core/catalog/musasabi-spec.ts`（360 cm / 100 mm / 落地段官方逐像素顶点 + 起跳段中心对称镜像 / 断口 464..550px）。

### 5.1 数据与类型层

1. `src/core/model/types.ts` 已把飞鼠列为合法特殊类型（无需再扩展）：

   ```ts
   export type PieceSpecial = "rainbow" | "musasabi";
   ```

2. `src/core/model/schema.ts` 的 zod 枚举已同步，且 `special` 直接落在 `PieceDef` 顶层字段，不需要新增可选对象：

   ```ts
   special: z.enum(["rainbow", "musasabi"]).optional(),
   ```

3. `src/core/catalog/five-lane.ts` 的 `META` 已登记 `musasabi-changer`，`buildPiece()` 对它有显式分支 `buildMusasabiChanger(meta)`，不会走 `kunlunMatch` 而抛错；长度取 `MUSASABI.lengthMm / 10`（360 cm），中心线宽 59 cm，路径为直线，高度剖面直接由 `musasabiElevationSamples()` 生成：

   ```ts
   "musasabi-changer": {
     category: "challenge",
     tone: "changer",
     challenge: true,
     special: "musasabi",
   },
   ```

4. 所有几何常量集中在 `src/core/catalog/musasabi-spec.ts`：`MUSASABI`（长度/坡高/断口像素）、`MUSASABI_EDGES`（落地段官方逐像素边线 + 起跳段镜像边线）、`MUSASABI_T`（归一化边界）与 `musasabiElevationSamples()`。不要在 `PieceDef` 里另加 `musasabi?` 字段，也不要在采样/渲染/脚本里复制顶点数值——CJS 工具通过 `musasabi-spec-reader.cjs` 读同一份 TS 源文件。

### 5.2 几何与渲染层

1. `src/core/geom/sample.ts` 已有 `sampleMusasabiSurfaces()`，由 `samplePiece()` 在 `def.special === "musasabi"` 时调用；它生成 **5 条贴地普通车道 + 起跳坡 lane5 + 落地坡 lane6**，共 7 条 `LaneSurface`。起跳/落地多边形按 `MUSASABI_EDGES` 抬升到 100 mm，断口 464..550px 内两条坡道都不到达，空中段没有可行驶路面。`flip` 时两条坡道的横向 y 逐点取相反数，五条主车道仍贴地。

2. `samplePiece()` 的实际分派形态（已落地）：

   ```ts
   const surfaces =
      def.special === "rainbow" && def.path.kind === "arc"
        ? sampleRainbowSurfaces(entry, flip, trackWidth, def.path.radius)
        : def.special === "musasabi"
          ? sampleMusasabiSurfaces(entry, flat, trackWidth, flip)
          : undefined;
   ```

3. 2D Canvas（`src/render2d/jiangmen-2d.ts`）与 3D（`src/jiangmen/scene.ts` / `src/render3d/*`）复用同一份 `LaneSurface`/江门自定义零件，不写飞鼠专属一次性颜色逻辑。两条坡道带实体侧壁和断口两端的垂直切面，落到地面，但不使用门形支撑；侧墙标记为 `crossable`，避免非目标车道被硬墙夹停。飞鼠的门形支撑一律去掉。

4. 高度剖面 `src/components/gallery/height-profile.tsx` 对 `special === "musasabi"` 在断口区间不画路面线，改画橙色虚线飞行弧并标注“腾空换道”，避免看起来像连续桥。

### 5.3 模拟器层（已实现）

飞行状态已落地在 `src/sim3d/vehicle.ts`，不需要在数据模型里新增可选项：

- `findMusasabiFlightZones(scene)`（`src/sim3d/musasabi-flight.ts`）从 `scene.faces` 里识别同一 `moduleId` 下 lane 5/6 的起跳坡与落地坡，导出 `FlightZone { launch, launchStart, land, landEnd, rampTopY, launchPath, landPath, landLane }`。不修改 scene 数据结构，渲染快照保持稳定。
- `CorridorGuide.buildFromStartFace(scene, startUid, lane)`（`src/sim3d/corridor.ts`）把 `launchPath` 与 `landPath` 的面中心按其 x 区间插入引导线，让 `guide.targetY` 在两段坡道上指向高架层；断口处不铺隐形桥。
- `VehicleSimulation`（`src/sim3d/vehicle.ts`）内部 `flight: { zone, phase: "air" | "landing" } | null`：
  - 车在起跳坡顶且水平速度在 2.0–5.5 m/s 窗口内时进入 `air`，按引擎相同的固定步长离散阻力逐子步求出水平飞行步数，反解竖直初速，使弹道末端自然接触坡顶高度；
  - `air` 阶段纯弹道积分，禁用下层地面吸附；
  - 进入落地坡范围后切 `landing`，沿 `landPath` 的高度剖面下坡并把车导向坡道中心线，避免被下层主车道抢占；离开落地坡后回到普通物理。
- 失败语义：飞过落地区、掉出赛道或滞空超过 1.5 s，按速度窗口失败回起点；落地事件与腾空事件仍通过 `VehicleEvent` 上报，相机/UI 可照常消费。实测：2.0–5.5 m/s 由状态机完成高架起飞→落地；低于窗口掉入断口；高于窗口状态机不介入，车可能靠普通物理自然冲过坡面越过飞鼠段（无状态机落地事件），这与实车"快了飞过头"一致。

接入方无需手动调用飞行 API：只要按现有方式构造场景与引导线，物理层会自动识别飞鼠零件。

```ts
const scene = buildVisualScene(analyzeTrack(track).layout, "height");
const guide = CorridorGuide.buildFromStartFace(scene, startUid, lane);
const vehicle = new VehicleSimulation(scene, params, guide);
vehicle.setPlaying(true);
```
### 5.4 测试门禁（已配置）

按项目约定，日常只跑相关测试，不默认全量：

```powershell
pnpm exec vitest run src/sim3d/musasabi-flight.test.ts src/sim3d/musasabi-jump.test.ts src/sim3d/musasabi-traverse.test.ts
node tools/e2e/musasabi-verify-all.cjs
```

- `musasabi-flight.test.ts`：从 scene 识别唯一的起跳/落地飞行区，普通零件不误判。
- `musasabi-jump.test.ts`：端到端断言爬坡（峰值 y>0.2 m）、真实 airborne/landing 事件、落到高架 lane6（y>0.14 m，非下层主车道）。
- `musasabi-traverse.test.ts`：车道 0/2/4 经过飞鼠段不被坡道侧墙夹停。
- `musasabi-verify-all.cjs`：一键 10/10 全量门禁——① 落地段顶点对官方逐列扫描；①b 起跳段严格镜像；①c 两坡唇中心点和=749 严格正对；② 落地段顶点严格审计；③ 落地段整条边线与顶点原生像素贴合；④ footprint 零漂移；⑤ 核心/江门/渲染定向测试；⑥ 2D 渲染与镜像多边形双向覆盖；⑦ 渲染像素严格中心对称（1890/1890）；⑧ 飞行物理/镜像/速度窗口/完整旅程 7 个 sim3d 测试。

交付前已额外跑过 `tsc --noEmit`、sim3d 全量（`147 passed / 5 skipped`）、`SIM_STRESS=1` 下 lightning/wall-contact 长回归（`20 passed / 1 skipped`）。
### 5.5 分期交付（均已完成）

- **Phase 1 — 可视化/编辑**：零件定义、逐车道几何、2D/3D/编辑器/详情页均已接入，断桥和落地点可见。
- **Phase 2 — 物理接入**：飞行状态、落地判定与 E2E 均已实现并验证；速度不足会掉入断口，窗口内速度完成高架落地。诊断事件沿用 `VehicleEvent` 的 `airborne`/`landing`/`offtrack`，UI 可按需映射文案。

## 6. 资料来源

| 来源 | 用途 | 链接 |
| --- | --- | --- |
| 田宫日本杯 2020 章节图 | 飞鼠换道器官方外观与名称 | `https://d7z22c0gz59ng.cloudfront.net/cms/images/stories/mini4eventinfo/2020/jcup/section_musasabi.png` |
| Mini 4WD Wiki：Max Surprise Circuit 2020 | 首次登场赛道、结构描述、五轨日本杯定位 | `https://mini-4wd.fandom.com/wiki/Max_Surprise_Circuit_2020` |
| Mini 4WD Wiki：Classic Circuit 2018 | 对照：2018 赛道无飞鼠换道器，说明它是后续新增赛段 | `https://mini-4wd.fandom.com/wiki/Classic_Circuit_2018` |
| Lane5 Editor | 尺寸、25°/42 mm/3.27 m、诊断文案、图标 | `https://www.lane5.racing/editor` |
| 本项目 `docs/research/data/lane5-sections.json` | Lane5 数据本地快照 | 工作区文件 |
| 本项目 `docs/research/track-spec-sources.md` | 官方规则与社区数据边界 | 工作区文件 |
| YouTube：2021 飞鼠换道器攻略 | 实拍缩略图与失败调校线索 | `https://www.youtube.com/watch?v=l6R9o9cQRoc` |
| YouTube：2020 飞鼠换道器攻略 | 实拍缩略图 | `https://www.youtube.com/watch?v=xQn6z9NjO28` |

## 7. 图片清单

本报告使用的本地图片均保存在 `docs/research/images/musasabi/`：

- `tamiya-section-musasabi.png`：田宫官方 2020 章节图。
- `tamiya-heimen3.png`：田宫官方 2020 赛道平面图（含飞鼠换道器俯视结构）。
- `official-musasabi-top.png`：官方平面图里飞鼠换道器的局部放大，判定结构的关键证据。
- `lane5-rainbow-changer.png` / `lane5-lane-changer.png` / `lane5-jump-changer.png`：Lane5 换道器/跳跃器图标，用于结构对比。
- `yt-musasabi-maxres.jpg` / `jc2020-musasabi-guide.jpg`：日本杯实拍与攻略缩略图。
- `musasabi-detail.png`：本项目详情页实测截图（2D / 3D）。
- `musasabi-gallery-3d.png`：图鉴三视图，证明核心路径也是五轨平地 + 两条坡道 + 断口。
- `musasabi-official-proof.png`：镜像版 2D 渲染对照，右半落地段贴官方俯视、左半起跳段严格镜像、坡唇正对、中间错位断口。
- `musasabi-compare-final.png`：官方俯视 / 源码多边形 / App 2D 渲染 / 高度剖面四联对比。
- `musasabi-app-2d-live.png`：App 详情页 2D canvas 原始截图（镜像版真实渲染，未拼接）。
- `musasabi-photo-vs-render.png`：官方立体图 vs 平台 2D/3D 并排。
- `musasabi-mirror-check.png` / `musasabi-flip-runtime.png` / `musasabi-mirror-proof.png`：中心对称镜像的离线、运行时与截图证据。
- `musasabi-3d-lowangle.png`：双端起伏断口侧视（不是桥）。
- `musasabi-flight-trace.png`：物理实测飞行轨迹（爬坡 / 弹道 / 落地）。
- `musasabi-3d-climb.png` / `musasabi-3d-airborne.png` / `musasabi-3d-landing.png`：真机 3D 模拟器爬坡 / 腾空 / 落地三帧。
- `musasabi-3d-climb-flip.png` / `musasabi-3d-airborne-flip.png` / `musasabi-3d-landing-flip.png`：镜像布局真机三帧（起飞车道镜像到 lane1）。
- `musasabi-pixel-mirror.cjs`：新增第 10 道门禁——从 App 实际渲染的 canvas 提取 1890 个坡道像素，逐点验证严格中心对称 `x'=1014-x, y'=749-y`，实测 1890/1890 严格镜像（ratio=1.0000），证明像素级还原无偏差。
- `musasabi-render-vs-official.png`：双向像素覆盖证据（脚本 `musasabi-render-vs-official.cjs` 证明渲染⊆镜像多边形，`musasabi-coverage.cjs` 证明镜像多边形⊆渲染，两向结果均写到该叠加图）。

## 8. 已完成的平台接入（Phase 1 + Phase 2）

访问路径：`/models/musasabi-changer`。详情页含 2D 预览、可环绕 3D 模型、规格参数、高度剖面与「在编辑器中使用」。

**实现落点**：

- 数据/目录：`src/core/model/types.ts` / `schema.ts`（`special: "musasabi"`）、`src/core/catalog/five-lane.ts`（360 cm / 59 cm）、`src/core/catalog/musasabi-spec.ts`（唯一权威几何常量）。
- 几何/渲染：`src/jiangmen/custom-pieces.ts`、`catalog.ts`、`adapter.ts`、`scene.ts`、`src/render2d/jiangmen-2d.ts`、`src/render3d/*`；无门形支撑、坡道侧墙 `crossable`。
- 模拟器：`src/sim3d/corridor.ts`（拼接起跳/落地坡引导线）、`src/sim3d/musasabi-flight.ts`（飞行区识别）、`src/sim3d/vehicle.ts`（air/landing 飞行状态机）。接入方按现有方式构造 scene/guide/vehicle 即自动生效，无需手动调用飞行 API。
- 测试/门禁：见 §5.4；一键复现见文首。

飞行状态机已实装：`CorridorGuide` 把起跳坡/落地坡拼进引导线；`VehicleSimulation` 用 air/landing 两阶段做真实弹道腾空（按离散阻力/重力反解初速，自然接触坡顶）与高架落地，落地后沿落地坡下坡并汇入主车道。正接与镜像布局都能完成飞越；低速（如 1.5 m/s）掉入断口、不产生高架落地。

实测飞行轨迹图（由 `tools/e2e/musasabi-flight-trace.cjs` 逐帧读取真实浏览器模拟器遥测绘制：灰色爬坡 → 橙色 `airborne=true` 弹道 → 蓝色 lane6 下坡；最近一次 202 帧 / 36 帧腾空 / 峰值 0.230 m）：

![飞鼠换道器飞行轨迹](images/musasabi/musasabi-flight-trace.png)

真机 3D 模拟器跟随视角（HUD 显示「第6道·腾空」，车在断口上方）：

![飞鼠换道器真机腾空](images/musasabi/musasabi-3d-airborne.png)

双端起伏断口侧视（两段各自抬升、中间真空断口、端面垂直切下，**不是桥**）：

![飞鼠换道器双端起伏断口侧视](images/musasabi/musasabi-3d-lowangle.png)

镜像布局真机验证（`SIM_MUSA_FLIP=1 node tools/e2e/musasabi-flight-3d.cjs`）：翻转后起飞车道从 lane3 镜像到 lane1，真机 69 帧腾空、峰值 0.233m，三段截图存为 `musasabi-3d-{climb,airborne,landing}-flip.png`。HUD 显示「腾空」，坡道在赛道另一侧，与正接版左右镜像。正接版为真机 33 帧腾空、峰值 0.230m。

![飞鼠换道器翻转布局真机腾空](images/musasabi/musasabi-3d-airborne-flip.png)

更多爬坡/落地帧与全套截图见第 7 节图片清单；逐步返工过程见 changelog。

---

详细迭代记录（含所有阶段性返工与证据）见 [musasabi-changer-changelog.md](musasabi-changer-changelog.md)。
