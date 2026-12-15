/**
 * 解析 docs/development-plan.md「开发计划」章节中的步骤列表。
 * 开发计划文档是唯一来源，进度页面在构建时读取它，避免两处维护。
 */

export interface PlanItem {
  /** 步骤编号，如 S0、S1 */
  id: string;
  /** 步骤说明 */
  title: string;
  /** 是否已完成 */
  done: boolean;
}

export interface Plan {
  items: PlanItem[];
  doneCount: number;
  totalCount: number;
}

const SECTION_HEADING = "## 开发计划";
const ITEM_PATTERN = /^- \[( |x)\] (S\d+)\. (.+)$/;
const ITERATION_PATTERN = /^- \[( |x)\] (S\d+)\. (.+)$/;

export function parsePlan(markdown: string): Plan {
  const start = markdown.indexOf(SECTION_HEADING);
  if (start === -1) {
    return { items: [], doneCount: 0, totalCount: 0 };
  }

  const nextHeading = markdown.indexOf("\n## ", start + SECTION_HEADING.length);
  const section = markdown.slice(
    start,
    nextHeading === -1 ? undefined : nextHeading,
  );

  const items: PlanItem[] = [];
  let doneCount = 0;
  const lines = section.split(/\r?\n/);
  for (let lineIndex = 0; lineIndex < lines.length; lineIndex++) {
    const line = lines[lineIndex]!;
    const match = ITEM_PATTERN.exec(line);
    if (!match) continue;
    const done = match[1] === "x";
    if (done) doneCount++;
    items.push({ id: match[2], title: match[3].trim(), done });
  }

  return {
    items,
    doneCount,
    totalCount: items.length,
  };
}

/**
 * 解析迭代日志文件中的记录。日志按每 100 条拆分到 docs/iterations/，
 * 每条仍是一行 `- [x] S<n>. ...`，格式与开发计划一致。
 */
export function parseIterations(markdowns: string[]): Plan {
  const items: PlanItem[] = [];
  let doneCount = 0;
  for (const markdown of markdowns) {
    for (const line of markdown.split(/\r?\n/)) {
      const match = ITERATION_PATTERN.exec(line);
      if (!match) continue;
      const done = match[1] === "x";
      if (done) doneCount++;
      items.push({ id: match[2], title: match[3].trim(), done });
    }
  }
  return { items, doneCount, totalCount: items.length };
}
