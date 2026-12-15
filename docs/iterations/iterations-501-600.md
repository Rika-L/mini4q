# 迭代记录 501–600

> 本文件记录第 501–600 条迭代（每条一个 S 编号），每 100 条一个文件。
> 由持续迭代工作树 continuous-improve 自动维护；开发进度页面从这些文件读取完成状态。

- [x] S456. 物理参数更新防御未知键：setParams 遍历 patch 时直接读取 PHYSICS_PARAM_LIMITS[paramKey]，若导入数据含未知键会在 limits[0] 处抛错；现在未知键直接跳过，21 项 store 测试通过。
- [x] S457. 画布缩放防御非法倍率：zoomBy 对 NaN/Infinity 会经 clampScale 跳到最小缩放、对 0/负倍率会异常翻转，误伤用户视图；现在非有限或非正倍率直接忽略，60 项编辑器测试通过。
- [x] S458. 模拟器支持粘贴调参：此前只能把调参复制到剪贴板、无法从剪贴板恢复；新增 parsePhysicsParams 纯函数（只接受已知键与有限数字、钳制到安全范围、非法内容返回空补丁）并在调参面板加「粘贴调参」入口与错误提示，4 项解析测试与 tsc 通过。
- [x] S459. 模拟器分段清统计：重置车辆会一并清掉峰值与事件，无法在保留当前位姿/时长的情况下对比下一段调参；新增 clearStats 只清峰值、事件计数与速度曲线，保留车辆位姿与时长，并在控制栏加「清统计」按钮，22 项 store 测试与 tsc 通过。
- [x] S460. HUD 数值格式化防御非有限值：控制栏直接用 toFixed，物理状态一旦出现 NaN/Infinity 就会在面板显示 NaN 文本；新增 formatMetric（固定小数位、非法值回退占位符）并统一套用时间/车速/里程/坐标/峰值显示，10 项 sparkline 测试与 tsc 通过。
- [x] S461. 复制回退清理临时节点：copyText 的兼容路径在 try 之外调用 textarea.select()，若它抛错，临时节点会永久留在 DOM 且原焦点不恢复；现在 select 与 execCommand 一并放进 try/finally 清理，4 项复制测试通过。
- [x] S462. 自由吸附防御非法网格间距：snapFreePose 对 NaN/Infinity/负数 grid 会用 Math.round(value/grid)*grid 算出 NaN 位姿并破坏布局；现在非法间距退化为不吸附网格（保留原始坐标），新增回归，17 项吸附测试通过。
- [x] S463. 标签布局防御非有限坐标：layoutLabels 对 NaN/Infinity 的 target 或 outward 会算出 NaN 矩形并画出异常标签；现在跳过非法标签项、保留合法项，新增回归，8 项标签测试通过。
- [x] S464. 绘制耗时滑窗防御非法值：pushDraw 收到 NaN/Infinity/负耗时会写进循环缓冲，均值与 P95 变成 NaN 且长期无法恢复；现在非法单次耗时直接忽略，8 项性能 store 测试通过。
- [x] S465. 模拟器新增键盘快捷键：加入纯函数 resolveSimulatorAction 解析 P 播放/暂停、R 重置、C 清统计，避开与刹车按钮冲突的空格键，并在控制面板挂载监听、显示快捷键提示；输入框聚焦、keyup、长按重复与修饰键均不触发，3 项解析测试与 tsc 通过。
- [x] S466. 命令面板高亮越界钳制：命令列表随编辑状态变化（如删除后动作减少），active 下标可能超出 results 范围，回车取到 undefined 看似失灵；新增 clampActiveIndex 纯函数并统一钳制高亮、ARIA 与滚动，2 项测试与 tsc 通过。
- [x] S467. 统一网格步长口径：GRID_STEPS 在 editor-store 与 jiangmen-2d 各定义一份，改一处会静默漂移；提取到 core/model/grid 并新增 normalizeGridStep（非法值回退 10cm），editor-store 继续重导出保持兼容，63 项相关测试与 tsc 通过。
- [x] S468. 导出图片说明防御非法统计：save-image 拼接 caption 时直接对统计值 toFixed，若布局统计出现 NaN/Infinity 会导出带 NaN 的图片说明；新增 imageCaption 纯函数（非法长度/尺寸回退 0）并接入，2 项测试与 tsc 通过。
- [x] S469. 已保存赛道支持搜索：赛道多时在列表里逐条找很费劲；新增 filterSavedTracks 纯函数（名称子串、大小写不敏感、空查询返回原数组）并在已保存赛道抽屉加搜索框与无结果提示，3 项测试与 tsc 通过。
- [x] S470. 图片说明截断改二分查找：renderTrackImage 对放不下的长说明逐字符调用 measureText，极长文本会做 O(n²) 次画布测量；新增 truncateToWidth 纯函数用二分查找最大可容纳长度，保持原有『至少留一字符+省略号』语义，14 项导出相关测试与 tsc 通过。
- [x] S471. 模拟器标记已调校状态：调参面板打开前无法看出参数是否偏离默认值；新增 isParamsModified 纯函数逐项比较默认参数，控制面板在调校按钮旁显示「已调校」徽标，6 项解析测试与 tsc 通过。
- [x] S472. 相机角度差防御非有限值：angleDelta 对 NaN/Infinity 输入会返回 NaN 并污染跟随相机朝向，导致视角卡死；现在非有限角度回退为 0，新增回归，21 项相机跟随测试通过。
- [x] S473. 相机跟随防御非法帧间隔：stepFollowCameraYaw 对 NaN/Infinity/负 delta 会通过 smoothFactor 与 clamp 算出 NaN 朝向；现在非法帧间隔保持当前朝向不变，新增回归，22 项相机跟随测试通过。
- [x] S474. 平滑系数防御非有限时间常数：smoothFactor 对 NaN/Infinity 时间常数会算出 NaN 平滑系数并污染相机跟随；现在非有限或非正时间常数统一返回 1（立即跟随），新增回归，23 项相机跟随测试通过。
- [x] S475. 速度曲线新增窗口均速：面板已有累计均速与窗口峰值，缺少对最近滑窗内速度水平直接读数；新增 windowAverage 纯函数（忽略非有限采样、空窗口回 0）并在面板显示「窗口均速」，12 项 sparkline 测试与 tsc 通过。
- [x] S476. 速度曲线无障碍摘要：svg 的 aria-label 固定为「最近速度曲线」，读屏用户拿不到峰值与均值；新增 sparklineSummary 纯函数生成含采样数/峰值/均值的中文摘要并接入 aria-label，14 项 sparkline 测试与 tsc 通过。
- [x] S477. 帧间隔上报数量防御非法值：reportFrames 收到 NaN/Infinity/负数等非有限 count 时，Math.min 结果可能非整数，summarize 里 sortScratch.length = NaN 会抛异常并中断 rAF 上报；新增 recentWindowStart 纯函数统一钳制起点与长度，非有限/负数上报整批忽略，120 帧上报与边界测试通过，11 项性能 store 测试与 tsc 通过。
- [x] S478. 帧间隔校验范围与统计窗口对齐：reportFrames 在批量上报超过 60 帧时把整批（最多 120）都做合法性校验，复用缓冲里已滚出窗口的非法旧值会误让整批被丢弃；现在只校验并读取 recentWindowStart 定位出的最近窗口，小数数量与起点口径统一，12 项性能 store 测试与 tsc 通过。
- [x] S479. 单件旋转统一整圈口径：rotatePiece 直接累加原始 delta，旋转 360°/-720° 会写入无意义的新 turn（批处理 rotatePieces/rotateTrack 却会归一化为 0 并复用原赛道），造成撤销历史与口径不一致；现在先 normalizeAngle 再判断与累加，375° 仍得到 15°，33 项编辑测试与 tsc 通过。
- [x] S480. 镜像不存在的模块不提交空变更：toggleFlip 直接 mapPiece 后无条件 commit，uid 已失效时仍生成新赛道与撤销记录；现在复用 updatePiece 的查找与差异判断，未知 uid 返回原引用，34 项编辑测试与 tsc 通过。
- [x] S481. 速度曲线摘要增加整体趋势：读屏用户只能听到采样数/峰值/均值，无法判断车速在窗口内是升是降；新增 speedTrend 纯函数比较前后半窗均值（1 km/h 内视为持平，忽略非有限采样）并并入 aria-label，17 项 sparkline 测试与 tsc 通过。
- [x] S482. 相机取景防御负边距：fitCamera 用 width-padding*2 算可用区域，负 padding 会把可用尺寸放大到超出画布导致取景裁切，NaN/Infinity 边距则让缩放变成 NaN；现在边距统一钳制为有限非负值（非法值回退 0），11 项相机测试与 tsc 通过。
- [x] S483. 容量格式化补齐 GB 分档：formatBytes 超过 1 MB 一律显示 MB，本地数据量增大后会出现几千 MB 的冗长文本；现在 1 GB 起改用 GB 显示并保留一位小数，7 项存储测试与 tsc 通过。
- [x] S484. 兜底标签留在可用区域内：layoutLabels 所有候选方向被遮挡时会把标签放到目标外侧固定距离，完全无视 bounds，目标靠近画布边缘时标签飞出可视区；现在兜底矩形按 bounds 钳制并据钳制后的中心重算引线锚点，9 项标签测试与 tsc 通过。
- [x] S485. 视觉拾取防御非有限坐标：pickVisualPiece 遇到 NaN/Infinity 指针时包围盒比较全为 false，会穿过预筛进入多边形射线法并可能误命中；现在入口直接拒绝非法坐标，7 项拾取测试与 tsc 通过。
- [x] S486. 计划与迭代日志共用行格式正则：plan.ts 中 ITEM_PATTERN 与 ITERATION_PATTERN 完全相同却各写一份，格式调整时极易只改一处导致进度页解析不一致；现在统一为单一常量并新增两种解析器格式一致性回归，6 项计划测试与 tsc 通过。
- [x] S487. 复制回退防御挂节点失败：copyText 在 try 之外调用 appendChild，DOM 异常时临时 textarea 不会进入 finally、也不会恢复原焦点；现在把节点配置与挂载一并纳入 try/finally，新增挂载失败回归，5 项复制测试与 tsc 通过。
- [x] S488. 模拟器导出速度曲线 CSV：速度采样与事件只能在面板上查看，无法拿去做离线对比；新增 speedHistoryCsv 纯函数（表头/采样值/事件标记，忽略越界标记与非有限值留空）并在曲线统计栏加导出按钮，使用现有 downloadBlob 带 BOM 下载，4 项导出测试、21 项模拟器相关测试与 tsc 通过。
- [x] S489. 导出画布防御非有限边界：imageLayout 对 NaN/Infinity 的 bounds 会算出 NaN 内容高度，赋值给 canvas.height 后导出 1px 坏图；现在边界非法时回退到 1×1 宽高比，画布尺寸与说明区均保持有限正整数，11 项导出测试与 tsc 通过。
- [x] S490. 图鉴搜索支持类别关键词：模型图鉴只能按名称/id/家族搜索，输入「直道」「弯道」或 straight/corner 无结果；抽取出 gallerySearchIndex/filterGalleryDefs 纯函数并补充类别中文与英文关键词，接入图鉴后保留原筛选逻辑，4 项筛选测试与 tsc 通过。
- [x] S491. 几何拾取防御非有限坐标：pickPiece 与视觉拾取一样，NaN/Infinity 指针会让包围盒预筛全部通过并误命中；现在入口直接拒绝非法坐标，与 pickVisualPiece 行为一致，10 项几何拾取测试与 tsc 通过。
- [x] S492. 命令面板筛选逻辑提取为纯函数：filterPaletteCommands 统一空查询/搜索匹配/可用项置顶逻辑，原来 normalized 在 useMemo 外计算却不在依赖里、且逻辑散落在组件内难测试；现在抽到 command-palette-utils 并补 4 项筛选回归，6 项工具测试与 tsc 通过。
- [x] S493. 内置赛道副本深拷贝自由位姿：copyBuiltinTrack 只浅拷贝模块，free 位姿对象仍与冻结模板共享，编辑副本时修改 x/y/heading 会顺着引用污染模板；现在单独克隆 free 并补引用隔离回归，6 项预设测试与 tsc 通过。
- [x] S494. 多选取消主项不清空离散选择：Ctrl+点击攒出 {主项+离散项} 后，再点主项会将 selectedUid 与 selection 全部清空，离散选择凭空消失；现在复用收缩区间到空时的逻辑，以第一个离散项作为新主项，32 项多选测试及相关 store 测试、tsc 通过。
- [x] S495. 模拟器新增视角切换快捷键：相机模式只能点按钮切换，观察不同视角时手要离开赛道；新增 V 键按环绕→跟随→小车视角循环，cycleCameraMode 纯函数与控制栏按钮共用顺序，4 项快捷键测试与 tsc 通过。
- [x] S496. 场景构建指标防御非法值：setPrepare 原样写入 ms 与面数，NaN/Infinity/负数会让性能面板显示 NaN 文本；现在非有限或负值回退 0、面数取整，13 项性能 store 测试与 tsc 通过。
- [x] S497. 位置平滑时间常数防御非法基值：followPositionTimeConstant 只校验 rate，baseSeconds 为 NaN/Infinity/负数时会算出非法时间常数并让跟随相机位置插值失效；现在非法基值返回 0（立即跟随），24 项相机跟随测试与 tsc 通过。
- [x] S498. 跟随相机角速度上限防御非法值：stepFollowCameraYaw 信任 options.maxYawRate，NaN/负数会让 clamp 的 min>max 返回反向边界、朝向突变；现在非法值回退默认 8 rad/s，25 项相机跟随测试与 tsc 通过。
- [x] S499. 跟随相机传送阈值防御非法值：stepFollowCameraYaw 信任 options.teleportThreshold，负数会让每帧都判定为传送导致朝向硬跳、NaN 则永不传送；现在非法值回退默认 90°，26 项相机跟随测试与 tsc 通过。
- [x] S500. 导出截断不拆散 emoji：truncateToWidth 按 UTF-16 码元二分截断，赛道名含 emoji 时可能把代理对切成半个高代理，导出说明出现乱码；现在截断后回退到完整字符边界，4 项截断测试与 tsc 通过。
