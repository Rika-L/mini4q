# 迭代记录 S1101-S1200
- [x] S1103. 地面探测忽略非法探测深度：CollisionWorld.sampleGround 未校验 maxDistance，负值/-Infinity 让平地误判为空中；非有限或负值回退默认 3，补 1 项测试、render3d 与 sim3d 462 项测试（5 跳过）及 tsc 通过。
- [x] S1102. 方向键移动多选主项时保留选区：selectRelative 移动主选项时把多选区间塌缩为单项，丢失高亮/编辑范围；保留锚点仅更新主选项，补 1 项测试、core 与 state 2397 项测试及 tsc 通过。
- [x] S1101. 图鉴全部筛选隐藏未知分类：分类计数忽略未知类别但全部筛选仍渲染，徽标数与卡片数不一致；filterGalleryDefs 与计数统一用有效分类集合，补 1 项测试、components 254 项测试及 tsc 通过。
