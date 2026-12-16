# 迭代记录 S1101-S1200
- [x] S1109. 负滚阻不再给滑行车辆加速：stepDynamics 未校验 rollingResistance 符号，负值把耗散项变助力让滑行加速；负值按 0 处理，补 1 项测试、render3d 与 sim3d 464 项测试（5 跳过）及 tsc 通过。
- [x] S1108. 重复设置渲染器不触发状态更新：setRendererId 同值仍写 localStorage 并新建 store 状态造成无意义重渲染；加同值早退，补 1 项测试、core 与 state 2399 项测试及 tsc 通过。
- [x] S1107. 损坏拖放提示数值不误称插入模块：pieceDropLabel 把 NaN/Infinity 命中下标当有效命中、损坏数量当非空赛道；非有限值按未命中/空赛道处理，补 2 项测试、components 258 项测试及 tsc 通过。
- [x] S1106. 负最高车速不再强行驱动车辆：stepDynamics 用负 maxSpeed 时上下界反转，静止车辆被钳到正值凭空起步；负值按 0 处理，补 1 项测试、render3d 与 sim3d 463 项测试（5 跳过）及 tsc 通过。
- [x] S1105. 插入模块时忽略损坏的模板位姿：insertPiece 原样带入模板 NaN/Infinity 的 free 坐标污染赛道；复用 sanitizeFree 清理，补 1 项测试、core 与 state 2398 项测试及 tsc 通过。
- [x] S1104. 图鉴筛选容忍损坏目录容器：目录为 null/非数组时 gallerySearchIndex/filterGalleryDefs/countGalleryFilters 抛 TypeError 令页面渲染失败；统一降级为空列表，补 1 项测试、components 255 项测试及 tsc 通过。
- [x] S1103. 地面探测忽略非法探测深度：CollisionWorld.sampleGround 未校验 maxDistance，负值/-Infinity 让平地误判为空中；非有限或负值回退默认 3，补 1 项测试、render3d 与 sim3d 462 项测试（5 跳过）及 tsc 通过。
- [x] S1102. 方向键移动多选主项时保留选区：selectRelative 移动主选项时把多选区间塌缩为单项，丢失高亮/编辑范围；保留锚点仅更新主选项，补 1 项测试、core 与 state 2397 项测试及 tsc 通过。
- [x] S1101. 图鉴全部筛选隐藏未知分类：分类计数忽略未知类别但全部筛选仍渲染，徽标数与卡片数不一致；filterGalleryDefs 与计数统一用有效分类集合，补 1 项测试、components 254 项测试及 tsc 通过。
