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

/** 只匹配独占一行的二级标题，避免正文里的 "## 开发计划" 提及或 "### 开发计划" 子标题被误认作章节起点。 */
const SECTION_HEADING_PATTERN = /^##[ \t]+开发计划[ \t]*(?:#+[ \t]*)?$/;
/** 下一个二级标题（同样只认独占一行的行），用于截断当前章节。 */
const NEXT_SECTION_PATTERN = /^##[ \t]/;
/** 开发计划与迭代日志共用同一行格式，避免两处正则漂移。 */
const ITEM_PATTERN = /^- \[( |x)\] (S\d+)\. (.+)$/;

/** 去掉文档开头的 UTF-8 BOM；readFileSync('utf8') 会保留它，使首行标题/条目匹配失败。 */
function stripLeadingBom(text: string): string {
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
}

/**
 * 迭代日志文件名按起始编号数值排序。
 * 直接字典序会把 iterations-1001-1100.md 排到 iterations-101-200.md 之前，
 * 导致进度页在超过 1000 条后顺序错乱。
 */
export function sortIterationFiles(names: string[]): string[] {
  if (!Array.isArray(names)) return [];
  const validNames = names.filter((name): name is string => typeof name === "string");
  const startOf = (name: string) => {
    const cached = startCache.get(name);
    if (cached !== undefined) return cached;
    const parsed = Number(/^iterations-(\d+)-/.exec(name)?.[1] ?? 0);
    // 超长编号前缀会解析成 Infinity，排序时永远沉底并挤掉正常日志的顺序；
    // 非法数值按起始编号 0 处理，保持与无编号文件一致的兜底口径。
    const start = Number.isFinite(parsed) ? parsed : 0;
    startCache.set(name, start);
    return start;
  };
  return [...validNames].sort((a, b) => {
    return startOf(a) - startOf(b) || a.localeCompare(b);
  });
}

const startCache = new Map<string, number>();

export function parsePlan(markdown: string): Plan {
  if (typeof markdown !== "string") return { items: [], doneCount: 0, totalCount: 0 };
  const lines = stripLeadingBom(markdown).split(/\r?\n/);
  const start = lines.findIndex((line) => SECTION_HEADING_PATTERN.test(line));
  if (start === -1) {
    return { items: [], doneCount: 0, totalCount: 0 };
  }

  const items: PlanItem[] = [];
  let doneCount = 0;
  for (let lineIndex = start + 1; lineIndex < lines.length; lineIndex++) {
    const line = lines[lineIndex]!;
    if (NEXT_SECTION_PATTERN.test(line)) break;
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
  const seen = new Set<string>();
  if (!Array.isArray(markdowns)) return { items, doneCount, totalCount: 0 };
  for (const markdown of markdowns) {
    if (typeof markdown !== "string") continue;
    for (const line of stripLeadingBom(markdown).split(/\r?\n/)) {
      const match = ITEM_PATTERN.exec(line);
      if (!match) continue;
      const done = match[1] === "x";
      const title = match[3].trim();
      // 只去掉整条完全相同的重复归档；历史日志里同编号但内容不同的记录是真实迭代，
      // 按编号去重会把它们误删，让进度页少显示几十条已完成工作。
      const key = `${match[1]}\u0000${match[2]}\u0000${title}`;
      if (seen.has(key)) continue;
      seen.add(key);
      if (done) doneCount++;
      items.push({ id: match[2]!, title, done });
    }
  }
  return { items, doneCount, totalCount: items.length };
}

/** 从迭代记录里取最大的 S 编号，作为"当前迭代号"展示（历史可能有重复编号）。 */
export function latestIterationId(items: readonly PlanItem[]): string | null {
  let latest: number | null = null;
  let id = "";
  if (!Array.isArray(items)) return null;
  for (const item of items) {
    const parsed = Number(/^S(\d+)$/.exec(item?.id ?? "")?.[1] ?? -1);
    // 超长编号会解析成 Infinity 或失去精度，比较时永远胜出、把进度页的
    // 当前迭代号显示成畸形值；只接受安全整数编号。
    const value = Number.isSafeInteger(parsed) ? parsed : -1;
    if (value >= 0 && (latest === null || value > latest)) {
      latest = value;
      id = item.id;
    }
  }
  return latest === null ? null : id;
}
