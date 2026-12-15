# 迭代记录 S1001-S1100
- [x] S1001. 江门原点换算容忍非有限相机与视口：jiangmenOrigin 对非有限相机/视口分量生成 NaN 原点把赛道移出画布；逐项有限化回退，补 2 项测试、组件与 render2d 326 项测试及 tsc 通过。
- [x] S1002. 事件采样容忍损坏的统计数组：addEvents/pushSpeedSample 对 null/非数组 events/speedHistory/speedMarkers 调用 slice/map 抛 TypeError；统一按空统计规范化并写回，补 1 项测试、core+state 2365 项测试与 tsc 通过。
- [x] S1003. 赛道网格容忍畸形面集合：buildTrackMesh 把 null/基本类型 TrackFaces 作 WeakMap 键抛 TypeError 中断 3D 预览；非对象回退共享空网格，补 1 项测试、render3d 与 sim3d 420 项测试及 tsc 通过。
- [x] S1004. A/B 标注忽略损坏的起点端口：多起点赛道挑选锚点时 distance2 对 null 端口读 x 抛 TypeError；畸形坐标按无穷远处理，补 1 项测试、jiangmen 1541 项测试与 tsc 通过。
