# 迭代记录 S1201-S1300
- [x] S1202. 可视坐标缩放拒绝超出浮点范围的顶点：buildVisualGeometry 缩放极大有限坐标后转 Float32Array 变成 ±Infinity/NaN；加有界缩放助手并在各写入路径拒绝越界顶点，补 2 项测试、render3d 与 sim3d 508 项测试（5 跳过）及 tsc 通过。
- [x] S1201. 新建赛道忽略损坏的起点定义：createTrack 把非字符串/空串 startDefId 传给 createPiece 产出非法 defId，最终 trackSchema.parse 抛 ZodError；创建前校验否则按空画布处理，补 1 项测试、core 与 state 2437 项测试及 tsc 通过。
