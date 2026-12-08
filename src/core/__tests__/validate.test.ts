import { describe, expect, it } from "vitest";
import { getPieceDef } from "../catalog";
import { analyzeTrack, CLEARANCE } from "../geom/validate";
import { createPiece, createTrack } from "../model/factory";
import type { PieceDef, Track } from "../model/types";

const withPieces = (...ids: string[]): Track => {
  const base = createTrack({ now: new Date("2026-12-08T00:00:00Z") });
  return { ...base, pieces: ids.map((id) => createPiece(id)) };
};

const codes = (track: Track, lookup = getPieceDef) => analyzeTrack(track, lookup).issues.map((i) => i.code);

/** 替换目录中某个模块的定义，其余保持不变 */
function override(id: string, patch: Partial<PieceDef>) {
  return (defId: string) => {
    const def = getPieceDef(defId);
    return def && defId === id ? { ...def, ...patch } : def;
  };
}

/**
 * 「起点 + 一条全长直道」是一条边，其余三条边各是「90° 弯道 + 两条全长直道」，
 * 共 7 条全长直道、4 个 90° 弯道。可以把起点之后的第一条直道换成别的模块
 */
function rectangle(firstStraight = "straight-full"): Track {
  const ids = ["start", firstStraight];
  for (let i = 0; i < 3; i++) ids.push("corner-90", "straight-full", "straight-full");
  ids.push("corner-90");
  return withPieces(...ids);
}

describe("结构校验", () => {
  it("只有起点时不报告问题", () => {
    expect(codes(withPieces("start"))).toEqual([]);
  });

  it("第一个模块不是起点时报告错误", () => {
    const issues = analyzeTrack(withPieces("straight-full")).issues;
    expect(issues).toContainEqual(expect.objectContaining({ code: "first-not-start", level: "error" }));
  });

  it("目录中不存在的模块报告错误", () => {
    const issues = analyzeTrack(withPieces("start", "no-such-piece")).issues;
    expect(issues).toContainEqual(expect.objectContaining({ code: "unknown-piece", level: "error", pieceIndex: 1 }));
  });

  it("未闭合的赛道只给出提示", () => {
    const issues = analyzeTrack(withPieces("start", "straight-full")).issues;
    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatchObject({ code: "not-closed", level: "info" });
  });

  it("矩形赛道没有问题", () => {
    expect(codes(rectangle())).toEqual([]);
  });
});

describe("高度校验", () => {
  it("闭合但高度不一致时报告警告", () => {
    const track = rectangle("slope-full-up");
    const { layout, issues } = analyzeTrack(track);
    expect(layout.closure.offset).toBeLessThanOrEqual(1);
    expect(Math.abs(layout.closure.heightDiff)).toBeGreaterThan(2);
    expect(issues).toContainEqual(expect.objectContaining({ code: "height-not-zero", level: "warning" }));
  });

  it("落差大于当前高度的断崖报告错误", () => {
    const issues = analyzeTrack(withPieces("start", "cliff-15")).issues;
    expect(issues).toContainEqual(expect.objectContaining({ code: "drop-too-high", level: "error", pieceIndex: 1 }));
  });

  it("高度足够时断崖不报告问题", () => {
    const issues = analyzeTrack(withPieces("start", "slope-full-up", "slope-full-up", "cliff-15")).issues;
    expect(issues.map((i) => i.code)).not.toContain("drop-too-high");
  });

  it("落到地面的断崖不需要高度", () => {
    expect(codes(withPieces("start", "cliff-ground"))).not.toContain("drop-too-high");
  });

  it("上坡与下坡数量不配平时给出警告", () => {
    expect(codes(withPieces("start", "slope-full-up", "straight-full"))).toContain("slope-unbalanced");
  });

  it("上坡与下坡配平时没有警告", () => {
    expect(codes(withPieces("start", "slope-full-up", "slope-full-down"))).not.toContain("slope-unbalanced");
  });
});

describe("重叠检测", () => {
  /**
   * 起点后接一小段抬高，再接一个折返的换道器，换道器从起点上方通过。
   * 抬高量为 0 时是同一高度重叠，抬高量足够时是立体交叉
   */
  function overpass(rise: number) {
    const track = withPieces("start", "straight-quarter", "lane-changer");
    track.pieces[2].turn = 180;
    return { track, lookup: override("straight-quarter", { height: { kind: "slope", rise } }) };
  }

  it("同一高度重叠报告错误", () => {
    const { track, lookup } = overpass(0);
    expect(analyzeTrack(track, lookup).issues).toContainEqual(
      expect.objectContaining({ code: "overlap", level: "error", pieceIndex: 0, otherIndex: 2 }),
    );
  });

  it("高度差不足时给出警告", () => {
    const { track, lookup } = overpass(40);
    expect(analyzeTrack(track, lookup).issues).toContainEqual(
      expect.objectContaining({ code: "clearance", level: "warning", pieceIndex: 0, otherIndex: 2 }),
    );
  });

  it("高度差达到净空时不报告问题", () => {
    const { track, lookup } = overpass(CLEARANCE);
    const found = codes(track, lookup);
    expect(found).not.toContain("overlap");
    expect(found).not.toContain("clearance");
  });

  it("相邻模块共用边界不算重叠", () => {
    expect(codes(withPieces("start", "straight-full", "corner-90", "straight-full"))).not.toContain("overlap");
  });

  it("闭合时首尾模块共用边界不算重叠", () => {
    expect(codes(rectangle())).not.toContain("overlap");
  });
});

describe("横坡校验", () => {
  it("渐变横坡没有转回水平时给出警告", () => {
    const lookup = override("straight-full", { roll: { from: 0, to: 90 } });
    expect(codes(rectangle(), lookup)).toContain("roll-not-level");
  });

  it("横坡转回水平时没有警告", () => {
    const lookup = override("straight-full", { roll: { from: 180, to: -180 } });
    expect(codes(rectangle(), lookup)).not.toContain("roll-not-level");
  });
});

describe("零件配对提示", () => {
  const track = (...specs: [string, boolean?][]) => {
    const base = createTrack();
    return { ...base, pieces: [createPiece("start"), ...specs.map(([id, flip]) => createPiece(id, { flip }))] };
  };
  const codes = (t: ReturnType<typeof track>) => analyzeTrack(t).issues.map((issue) => issue.code);

  it("横坡引入段与引出段数量相等时没有提示", () => {
    const t = track(["bank-45"], ["bank-corner-45"], ["bank-45", true]);
    expect(codes(t)).not.toContain("bank-unpaired");
  });

  it("缺少引出段时给出警告", () => {
    const issues = analyzeTrack(track(["bank-45"], ["bank-corner-45"])).issues;
    const issue = issues.find((i) => i.code === "bank-unpaired");
    expect(issue?.level).toBe("warning");
    expect(issue?.message).toContain("还缺 1 个引出段");
  });

  it("上坡与下坡不配平的提示写明还缺多少", () => {
    const issues = analyzeTrack(track(["slope-full-up"])).issues;
    expect(issues.find((i) => i.code === "slope-unbalanced")?.message).toContain("还缺 1 个坡尾");
  });
});
