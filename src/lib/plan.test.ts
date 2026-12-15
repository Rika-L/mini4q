import { describe, expect, it } from "vitest";
import { latestIterationId, parseIterations, parsePlan, sortIterationFiles } from "./plan";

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

  it("带 UTF-8 BOM 的文档仍能解析", () => {
    const plan = parsePlan("\ufeff## 开发计划\n- [x] S0. 第一步\n");
    expect(plan.items).toEqual([{ id: "S0", title: "第一步", done: true }]);
    const iterations = parseIterations(["\ufeff- [x] S1. 迭代记录\n"]);
    expect(iterations.items).toEqual([{ id: "S1", title: "迭代记录", done: true }]);
  });

  it("兼容 Windows 换行符", () => {
    const plan = parsePlan("## 开发计划\r\n\r\n- [x] S0. 第一步\r\n");
    expect(plan.items).toHaveLength(1);
    expect(plan.items[0].done).toBe(true);
  });

  it("只认独占一行的二级标题作为章节起点，忽略正文提及与子标题", () => {
    const misleading = [
      "正文中提到 ## 开发计划 不算章节起点",
      "### 开发计划",
      "- [x] S99. 伪章节里的条目",
      "## 开发计划   ",
      "- [x] S0. 真正的第一步",
      "## 其他章节",
      "- [ ] S1. 不应计入本章节",
    ].join("\n");
    expect(parsePlan(misleading)).toEqual({
      items: [{ id: "S0", title: "真正的第一步", done: true }],
      doneCount: 1,
      totalCount: 1,
    });
  });
});

describe("parseIterations", () => {
  it("解析多份迭代日志，按文件顺序合并所有迭代记录", () => {
    const first = "# 迭代记录\n\n- [x] S1. 第一步\n- [ ] S2. 第二步\n";
    const second = "# 迭代记录\n\n- [x] S3. 第三步\n";
    expect(parseIterations([first, second])).toEqual({
      items: [
        { id: "S1", title: "第一步", done: true },
        { id: "S2", title: "第二步", done: false },
        { id: "S3", title: "第三步", done: true },
      ],
      doneCount: 2,
      totalCount: 3,
    });
  });

  it("忽略标题、空行与说明文字，兼容 Windows 换行", () => {
    const markdown = "# 迭代记录\r\n\r\n> 说明文字\r\n\r\n- [x] S9. 某次迭代\r\n";
    const plan = parseIterations([markdown]);
    expect(plan.items).toEqual([{ id: "S9", title: "某次迭代", done: true }]);
  });

  it("与开发计划共用同一行格式", () => {
    const line = "- [x] S42. 共用格式";
    expect(parsePlan(`## 开发计划\n${line}`).items).toEqual(parseIterations([line]).items);
  });

  it("重复归档的同一迭代只计一次，避免进度翻倍", () => {
    const first = "- [x] S7. 首次记录\n";
    const duplicate = "- [x] S7. 首次记录\n- [x] S8. 另一条\n";
    const plan = parseIterations([first, duplicate]);
    expect(plan.items).toEqual([
      { id: "S7", title: "首次记录", done: true },
      { id: "S8", title: "另一条", done: true },
    ]);
    expect(plan.totalCount).toBe(2);
  });

  it("损坏的文档输入被忽略，不让进度页解析抛错", () => {
    expect(() => parsePlan(null as never)).not.toThrow();
    expect(parsePlan(null as never)).toEqual({ items: [], doneCount: 0, totalCount: 0 });
    expect(() => parseIterations(null as never)).not.toThrow();
    const plan = parseIterations([null as never, "- [x] S1. 有效", 42 as never] as never);
    expect(plan.items).toEqual([{ id: "S1", title: "有效", done: true }]);
  });

  it("同编号但内容不同的历史迭代都保留", () => {
    const markdown = "- [x] S7. 第一次工作\n- [x] S7. 另一次工作\n";
    const plan = parseIterations([markdown]);
    expect(plan.items.map((item) => item.title)).toEqual(["第一次工作", "另一次工作"]);
    expect(plan.totalCount).toBe(2);
  });
});

describe("sortIterationFiles", () => {
  it("按起始编号数值排序，跨千位也不会字典序错乱", () => {
    const names = ["iterations-1001-1100.md", "iterations-001-100.md", "iterations-101-200.md", "iterations-901-1000.md"];
    expect(sortIterationFiles(names)).toEqual([
      "iterations-001-100.md",
      "iterations-101-200.md",
      "iterations-901-1000.md",
      "iterations-1001-1100.md",
    ]);
  });

  it("不修改原数组，编号相同按名称兜底排序", () => {
    const names = ["iterations-501-600.md", "iterations-501-extra.md"];
    expect(sortIterationFiles(names)[0]).toBe("iterations-501-600.md");
    expect(names[0]).toBe("iterations-501-600.md");
  });

  it("多份文件重复比较后仍按数值起点与名称稳定排序", () => {
    const names = Array.from({ length: 32 }, (_, index) => `iterations-${index * 10 + 1}-${index * 10 + 10}.md`);
    const shuffled = names.toReversed();
    expect(sortIterationFiles(shuffled)).toEqual(names);
    expect(sortIterationFiles(shuffled)).toEqual(names);
    expect(shuffled).toEqual(names.toReversed());
  });

  it("畸形文件列表被忽略，不让进度页渲染抛错", () => {
    expect(() => sortIterationFiles(null as never)).not.toThrow();
    expect(sortIterationFiles(null as never)).toEqual([]);
    expect(sortIterationFiles([null as never, "iterations-101-200.md"] as never)).toEqual([
      "iterations-101-200.md",
    ]);
  });

  it("编号前缀溢出为 Infinity 的文件按 0 处理，不扰乱正常顺序", () => {
    const overflowName = `iterations-${"9".repeat(400)}-1000.md`;
    const names = [overflowName, "iterations-101-200.md", "iterations-901-1000.md"];
    expect(sortIterationFiles(names)).toEqual([
      overflowName,
      "iterations-101-200.md",
      "iterations-901-1000.md",
    ]);
  });
});

describe("latestIterationId", () => {
  it("返回最大的 S 编号，忽略记录顺序与重复", () => {
    const items = [
      { id: "S9", title: "a", done: true },
      { id: "S577", title: "b", done: true },
      { id: "S100", title: "c", done: true },
      { id: "S577", title: "d", done: true },
    ];
    expect(latestIterationId(items)).toBe("S577");
  });

  it("空列表返回 null", () => {
    expect(latestIterationId([])).toBeNull();
  });

  it("没有合法 S 编号时返回 null", () => {
    expect(latestIterationId([{ id: "draft", title: "x", done: false }])).toBeNull();
  });

  it("畸形迭代记录被忽略，不让进度页渲染抛错", () => {
    expect(() => latestIterationId(null as never)).not.toThrow();
    expect(latestIterationId(null as never)).toBeNull();
    expect(
      latestIterationId([null as never, { id: "S1", title: "有效", done: true }, { id: 42 as never, title: "无效", done: true }]),
    ).toBe("S1");
  });

  it("超出安全整数范围的编号不抢占当前迭代", () => {
    const items = [
      { id: "S577", title: "有效", done: true },
      { id: `S${"9".repeat(400)}`, title: "溢出", done: true },
    ];
    expect(latestIterationId(items)).toBe("S577");
  });
});
