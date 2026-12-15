import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { latestIterationId, parseIterations, sortIterationFiles } from "@/lib/plan";
import { cn } from "@/lib/utils";
import { CircleCheck, CircleDashed } from "lucide-react";

export const metadata = {
  title: "开发进度",
};

function readPlan() {
  const dir = path.join(process.cwd(), "docs", "iterations");
  const files = sortIterationFiles(readdirSync(dir).filter((name) => /^iterations-\d+-\d+\.md$/.test(name)));
  return parseIterations(files.map((name) => readFileSync(path.join(dir, name), "utf8")));
}

export default function ProgressPage() {
  const plan = readPlan();
  const percent = plan.totalCount === 0 ? 0 : Math.round((plan.doneCount / plan.totalCount) * 100);
  const latest = latestIterationId(plan.items);

  return (
    <main className="mx-auto max-w-3xl px-4 pt-6 pb-8">
      <header className="mb-6">
        <h1 className="text-2xl font-semibold tracking-tight">开发进度</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          进度来自 docs/iterations/ 下的迭代日志，每完成一次迭代更新一次。
        </p>
        {latest && (
          <p className="mt-1 text-xs text-muted-foreground">
            当前迭代 <span className="font-mono font-medium text-foreground">{latest}</span>
          </p>
        )}
      </header>

      <section className="mb-6" aria-label="总体进度">
        <div className="mb-2 flex items-center justify-between text-sm">
          <span className="font-medium">
            已完成 {plan.doneCount} / {plan.totalCount} 步
          </span>
          <span className="tabular-nums text-muted-foreground">{percent}%</span>
        </div>
        <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
          <div
            className="h-full rounded-full bg-primary transition-all"
            style={{ width: `${percent}%` }}
          />
        </div>
      </section>

      <ol className="flex flex-col gap-3">
        {plan.items.map((item, itemIndex) => {
          const Icon = item.done ? CircleCheck : CircleDashed;
          return (
            // 历史日志存在重复 S 编号（早期并行工作树合并），用序号保证 React key 唯一。
            <li key={`${itemIndex}-${item.id}`}>
              <Card>
                <CardContent
                  className={cn(
                    "flex items-start gap-3",
                    !item.done && "text-muted-foreground",
                  )}
                >
                  <Icon
                    className={cn("mt-0.5 size-5 shrink-0", item.done && "text-primary")}
                    aria-label={item.done ? "已完成" : "未完成"}
                  />
                  <Badge variant={item.done ? "default" : "outline"} className="mt-0.5 shrink-0 tabular-nums">
                    {item.id}
                  </Badge>
                  <span className="text-sm leading-6">{item.title}</span>
                </CardContent>
              </Card>
            </li>
          );
        })}
      </ol>
    </main>
  );
}
