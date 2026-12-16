# 迭代记录 S1201-S1300
- [x] S1205. 赛道网格跳过超出浮点范围的顶点：buildTrackMesh 接受大于 Float32 范围的有限坐标，转 Float32Array 变 Infinity 污染顶点缓冲；加可复用 Float32 范围守卫跳过越界面，补 2 项测试、render3d 与 sim3d 510 项测试（5 跳过）及 tsc 通过。
- [x] S1204. 损坏闭合高度差不生成无效提示：验证闭合缓存的 heightDiff 为 NaN/Infinity 时 Math.abs>tolerance 生成 Infinity mm 误导警告；非有限时跳过高度提示，补 1 项测试、core 与 state 2438 项测试及 tsc 通过。
- [x] S1203. 调参显示钳制极大有限值：调参显示对极大有限值直接 toFixed 把科学计数法写入输入框；先钳到 ±1e15 再格式化，补 1 项测试、components 320 项测试及 tsc 通过。
- [x] S1202. 可视坐标缩放拒绝超出浮点范围的顶点：buildVisualGeometry 缩放极大有限坐标后转 Float32Array 变成 ±Infinity/NaN；加有界缩放助手并在各写入路径拒绝越界顶点，补 2 项测试、render3d 与 sim3d 508 项测试（5 跳过）及 tsc 通过。
- [x] S1201. 新建赛道忽略损坏的起点定义：createTrack 把非字符串/空串 startDefId 传给 createPiece 产出非法 defId，最终 trackSchema.parse 抛 ZodError；创建前校验否则按空画布处理，补 1 项测试、core 与 state 2437 项测试及 tsc 通过。
