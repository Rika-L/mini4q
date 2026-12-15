# 迭代记录 501–600

> 本文件记录第 501–600 条迭代（每条一个 S 编号），每 100 条一个文件。
> 由持续迭代工作树 continuous-improve 自动维护；开发进度页面从这些文件读取完成状态。

- [x] S456. 物理参数更新防御未知键：setParams 遍历 patch 时直接读取 PHYSICS_PARAM_LIMITS[paramKey]，若导入数据含未知键会在 limits[0] 处抛错；现在未知键直接跳过，21 项 store 测试通过。
- [x] S457. 画布缩放防御非法倍率：zoomBy 对 NaN/Infinity 会经 clampScale 跳到最小缩放、对 0/负倍率会异常翻转，误伤用户视图；现在非有限或非正倍率直接忽略，60 项编辑器测试通过。
