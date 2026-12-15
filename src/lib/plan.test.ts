import { describe, expect, it } from "vitest";
import { parsePlan } from "./plan";

const markdown = `# 项目

## 开发计划

- [x] S0. 仓库与计划：初始化 Git
- [x] S1. 项目脚手架：创建 Next.js 工程
- [ ] S2. 数据模型与零件目录

## Git 规范

- 每个独立功能提交一次
`;

describe("parsePlan", () => {
  it("解析出开发计划中的步骤与勾选状态", () => {
    const plan = parsePlan(markdown);
    expect(plan.items).toEqual([
      { id: "S0", title: "仓库与计划：初始化 Git", done: true },
      { id: "S1", title: "项目脚手架：创建 Next.js 工程", done: true },
      { id: "S2", title: "数据模型与零件目录", done: false },
    ]);
    expect(plan.doneCount).toBe(2);
    expect(plan.totalCount).toBe(3);
  });

  it("没有开发计划章节时返回空结果", () => {
    expect(parsePlan("# 只有标题")).toEqual({ items: [], doneCount: 0, totalCount: 0 });
  });

  it("兼容 Windows 换行符", () => {
    const plan = parsePlan("## 开发计划\r\n\r\n- [x] S0. 第一步\r\n");
    expect(plan.items).toHaveLength(1);
    expect(plan.items[0].done).toBe(true);
  });
});
