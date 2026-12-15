# 迭代记录 S1001-S1100
- [x] S1001. 江门原点换算容忍非有限相机与视口：jiangmenOrigin 对非有限相机/视口分量生成 NaN 原点把赛道移出画布；逐项有限化回退，补 2 项测试、组件与 render2d 326 项测试及 tsc 通过。
- [x] S1002. 事件采样容忍损坏的统计数组：addEvents/pushSpeedSample 对 null/非数组 events/speedHistory/speedMarkers 调用 slice/map 抛 TypeError；统一按空统计规范化并写回，补 1 项测试、core+state 2365 项测试与 tsc 通过。
- [x] S1003. 赛道网格容忍畸形面集合：buildTrackMesh 把 null/基本类型 TrackFaces 作 WeakMap 键抛 TypeError 中断 3D 预览；非对象回退共享空网格，补 1 项测试、render3d 与 sim3d 420 项测试及 tsc 通过。
- [x] S1006. 编辑时间戳容忍非 Date 输入：commit 对字符串/数字/对象形式的 now 调 getTime 抛 TypeError 中断编辑；仅接受有效 Date 否则回退当前时间，补 1 项测试、core+state 2366 项测试与 tsc 通过。
- [x] S1008. 难点标注跳过损坏锚点：layoutDifficultyLabels 对 null/NaN 标注锚点读 x/y 抛 TypeError 中断整帧；过滤非法锚点后仅布局有效标注，补 1 项测试、jiangmen 1542 项测试与 tsc 通过。
- [x] S1005. 速度曲线摘要避免科学计数法：无障碍摘要对极大遥测采样调 toFixed(0) 仍输出 1.79e+308；改用已钳制的定点格式 formatSample，补 1 项测试、组件与 render2d 327 项测试及 tsc 通过。
- [x] S1007. 走廊引导容忍畸形场景容器：CorridorGuide.buildNodes 对 null/基本类型场景读 faces 抛 TypeError 使引导无法生成；非对象按无可用面生成空引导，补 1 项测试、render3d 与 sim3d 421 项测试及 tsc 通过。
- [x] S1004. A/B 标注忽略损坏的起点端口：多起点赛道挑选锚点时 distance2 对 null 端口读 x 抛 TypeError；畸形坐标按无穷远处理，补 1 项测试、jiangmen 1541 项测试与 tsc 通过。
