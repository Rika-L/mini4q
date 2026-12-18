import { describe, expect, it } from "vitest";
import { nextIssueIndex } from "./issue-navigation";

describe("nextIssueIndex 容忍损坏定位输入", () => {
  it("损坏列表容器返回 null 而不是抛 TypeError", () => {
    for (const damaged of [null, undefined, 42, "issues", {}]) {
      expect(() => nextIssueIndex(damaged as never, 0, 1)).not.toThrow();
      expect(nextIssueIndex(damaged as never, 0, 1)).toBeNull();
    }
  });

  it("非法当前下标按未选中处理，从首/末项开始", () => {
    const indices = [1, 4, 7];
    for (const current of [Number.NaN, Number.POSITIVE_INFINITY, -1, 1.5, null, undefined]) {
      expect(nextIssueIndex(indices, current as never, 1)).toBe(1);
      expect(nextIssueIndex(indices, current as never, -1)).toBe(7);
    }
  });

  it("损坏方向回退为不移动，避免取模算出错误下标", () => {
    const indices = [1, 4, 7];
    for (const direction of [0, 2, Number.NaN, null, undefined]) {
      expect(nextIssueIndex(indices, 4, direction as never)).toBeNull();
    }
  });
});
