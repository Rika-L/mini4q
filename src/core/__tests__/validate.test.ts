import { describe, expect, it } from "vitest";
import { getPieceDef } from "../catalog";
import { analyzeTrack, CLEARANCE, safeJoinedPairs, validateLayout } from "../geom/validate";
import { buildLayout, type TrackLayout } from "../geom/layout";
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
  // 起点 60 cm 半长，补一条 60 cm 直道让第一条边与其他边一样是 240 cm
  const ids = ["start", firstStraight, "straight-half"];
  for (let i = 0; i < 3; i++) ids.push("corner-90", "straight-full", "straight-full");
  ids.push("corner-90");
  return withPieces(...ids);
}

describe("safeJoinedPairs", () => {
  it("keeps only well-formed integer pairs and ignores damaged entries", () => {
    expect(safeJoinedPairs([
      [0, 2],
      [3, 4, 5],
      [1.5, 2],
      null,
      "pair",
      [-1, 2],
      [Number.MAX_SAFE_INTEGER, 0],
    ] as never)).toEqual([[0, 2], [3, 4]]);
  });

  it("returns an empty list for a missing or non-array closure table", () => {
    expect(safeJoinedPairs(null)).toEqual([]);
    expect(safeJoinedPairs(undefined)).toEqual([]);
    expect(safeJoinedPairs("pairs" as never)).toEqual([]);
  });
});

describe("结构校验", () => {
  it("空画布不报告问题", () => {
    expect(codes(withPieces())).toEqual([]);
  });

  it("只有起点时不报告问题", () => {
    expect(codes(withPieces("start"))).toEqual([]);
    expect(codes(withPieces("start-120"))).toEqual([]);
  });

  it("第一个模块不是起点时也不报告错误", () => {
    expect(codes(withPieces("straight-full"))).toEqual([]);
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

  it("缺失闭合结果时仍返回未闭合提示而不抛错", () => {
    const layout = buildLayout(withPieces("start", "straight-full"));
    const damaged: TrackLayout = { ...layout, closure: null as unknown as TrackLayout["closure"] };
    const issues = validateLayout(damaged);
    expect(issues).toContainEqual(expect.objectContaining({ code: "not-closed", level: "info" }));
  });

  it("闭合标记与非法环数矛盾时按未闭合处理", () => {
    const layout = buildLayout(withPieces("start", "straight-full"));
    for (const loops of [Number.NaN, Number.POSITIVE_INFINITY, -1, 2, "1"]) {
      const damaged: TrackLayout = {
        ...layout,
        closure: { ...layout.closure, closed: true, loops: loops as never },
      };
      const issues = validateLayout(damaged);
      expect(issues).toContainEqual(expect.objectContaining({ code: "not-closed", level: "info" }));
      expect(issues.filter((issue) => issue.code === "height-not-zero" || issue.code === "roll-not-level")).toEqual([]);
    }
  });

  it("闭合结果里的接合表损坏时校验不抛异常", () => {
    const layout = buildLayout(rectangle());
    expect(layout.closure.closed).toBe(true);
    for (const joinedPairs of [null, undefined, "bad", [null, "x", {}, [1], [1, 2, 3], [-1, 2]]]) {
      const damaged: TrackLayout = {
        ...layout,
        closure: { ...layout.closure, joinedPairs: joinedPairs as never },
      };
      expect(() => validateLayout(damaged)).not.toThrow();
    }
  });

  it("闭合结果里超出编码范围的接合下标不会中断校验", () => {
    const layout = buildLayout(rectangle());
    const tooLarge = Number.MAX_SAFE_INTEGER;
    const damaged: TrackLayout = {
      ...layout,
      closure: { ...layout.closure, joinedPairs: [[0, 1], [tooLarge, tooLarge]] as never },
    };
    expect(() => validateLayout(damaged)).not.toThrow();
  });

  it("非有限坐标不产生 NaN/Infinity 的闭合描述", () => {
    for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      const base = createTrack();
      const track = {
        ...base,
        pieces: [
          createPiece("start"),
          createPiece("straight-full", { free: { x: bad, y: 0, heading: 0 } }),
        ],
      };
      const issues = analyzeTrack(track).issues;
      const notClosed = issues.find((issue) => issue.code === "not-closed");
      expect(notClosed).toBeDefined();
      expect(notClosed!.message).not.toMatch(/NaN|Infinity/);
    }
  });

  it("矩形赛道没有问题", () => {
    expect(codes(rectangle())).toEqual([]);
  });
});

describe("高度校验", () => {
  it("闭合但高度不一致时报告警告", () => {
    const track = rectangle();
    const { layout, issues } = analyzeTrack(track, override("straight-full", { height: { kind: "slope", rise: 75 } }));
    expect(layout.closure.offset).toBeLessThanOrEqual(1);
    expect(Math.abs(layout.closure.heightDiff)).toBeGreaterThan(2);
    expect(issues).toContainEqual(expect.objectContaining({ code: "height-not-zero", level: "warning" }));
  });

  it("损坏的非有限高度差不生成 Infinity mm 的警告", () => {
    const layout = buildLayout(rectangle());
    for (const heightDiff of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      const damaged: TrackLayout = {
        ...layout,
        closure: { ...layout.closure, closed: true, loops: 1, heightDiff: heightDiff as never },
      };
      const issues = validateLayout(damaged);
      expect(issues.filter((issue) => issue.code === "height-not-zero")).toEqual([]);
      for (const issue of issues) expect(issue.message).not.toMatch(/NaN|Infinity/);
    }
  });

  it("落差大于当前高度的断崖报告错误", () => {
    const issues = analyzeTrack(withPieces("start", "cliff-15")).issues;
    expect(issues).toContainEqual(expect.objectContaining({ code: "drop-too-high", level: "error", pieceIndex: 1 }));
  });

  it("反接断崖是抬升，不报告落到地面以下的错误", () => {
    const base = withPieces("start", "cliff-15");
    const track: Track = {
      ...base,
      pieces: [base.pieces[0]!, { ...base.pieces[1]!, reverse: true }],
    };
    expect(codes(track)).not.toContain("drop-too-high");
  });

  it("高度足够时断崖不报告问题", () => {
    const issues = analyzeTrack(withPieces("start", "bank-30", "bank-30", "cliff-15")).issues;
    expect(issues.map((i) => i.code)).not.toContain("drop-too-high");
  });

  it("落到地面的断崖不需要高度", () => {
    expect(codes(withPieces("start", "cliff-ground"))).not.toContain("drop-too-high");
  });

  it("非有限断崖高度不产生误导性错误或 Infinity 描述", () => {
    for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      const issues = codes(withPieces("start", "cliff-15"), override("cliff-15", { height: { kind: "drop", height: bad } }));
      expect(issues).not.toContain("drop-too-high");
      for (const issue of analyzeTrack(withPieces("start", "cliff-15"), override("cliff-15", { height: { kind: "drop", height: bad } })).issues) {
        expect(issue.message).not.toMatch(/NaN|Infinity/);
      }
    }
  });

  it("overflowed entry height does not produce an Infinity drop message", () => {
    const track = withPieces("start", "cliff-15", "cliff-15", "cliff-15");
    const lookup = override("cliff-15", { height: { kind: "drop", height: Number.MAX_VALUE } });
    const { issues } = analyzeTrack(track, lookup);
    expect(issues.every((issue) => !/NaN|Infinity/.test(issue.message))).toBe(true);
  });

});

describe("重叠检测", () => {
  /**
   * 起点后接一小段抬高，再接一个折返的换道器，换道器从起点上方通过。
   * 抬高量为 0 时是同一高度重叠，抬高量足够时是立体交叉
   */
  function overpass(rise: number) {
    const track = withPieces("start", "straight-quarter", "overpass-changer");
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

  it("缓存布局的轨宽损坏时仍按默认宽度报告净空警告", () => {
    const { track, lookup } = overpass(40);
    const layout = buildLayout(track, lookup);
    for (const width of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      const damaged: TrackLayout = { ...layout, trackWidth: width };
      const issues = validateLayout(damaged);
      expect(issues).toContainEqual(
        expect.objectContaining({ code: "clearance", level: "warning", pieceIndex: 0, otherIndex: 2 }),
      );
      expect(issues.every((issue) => !/NaN|Infinity/.test(issue.message))).toBe(true);
    }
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

  it("闭环收口后追加游离模块时仍检查真实收口处的横坡", () => {
    const base = rectangle();
    const detached = createPiece("straight-full", { free: { x: 1000, y: 1000, heading: 0 } });
    const track = { ...base, pieces: [...base.pieces, detached] };
    const lookup = override("straight-full", { roll: { from: 0, to: 90 } });
    expect(codes(track, lookup)).toContain("roll-not-level");
  });

  it("横坡转回水平时没有警告", () => {
    const lookup = override("straight-full", { roll: { from: 180, to: -180 } });
    expect(codes(rectangle(), lookup)).not.toContain("roll-not-level");
  });

  it("非有限横坡不产生误导性的未回水平警告", () => {
    for (const invalid of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      const lookup = override("straight-full", { roll: invalid });
      expect(codes(rectangle(), lookup)).not.toContain("roll-not-level");
    }
  });
});


describe("自由摆放后的重叠检测", () => {
  it("数组中相邻但未端口相连的两个模块重叠时报错", () => {
    const base = createTrack({ startDefId: "start" });
    const track = {
      ...base,
      pieces: [
        base.pieces[0]!,
        createPiece("straight-full", { free: { x: 20, y: 0, heading: 0 } }),
        // 错位 20cm：路面仍重叠，但端口相距 20cm > 6cm 连接容差，不会被误判为相连
        createPiece("straight-full", { free: { x: 40, y: 0, heading: 0 } }),
      ],
    };
    const issues = analyzeTrack(track).issues;
    expect(issues.some((i) => i.code === "overlap" && i.pieceIndex === 1 && i.otherIndex === 2)).toBe(true);
  });

  it("端口相连的相邻模块仍不算重叠", () => {
    expect(codes(withPieces("start", "straight-full", "straight-full"))).not.toContain("overlap");
  });
});

describe("完全重叠的模块不形成伪闭环", () => {
  it("两个模块完全叠在一起时闭合判定为 false", () => {
    const base = createTrack({ startDefId: "start" });
    const track = {
      ...base,
      pieces: [
        base.pieces[0]!,
        createPiece("straight-full", { free: { x: 20, y: 0, heading: 0 } }),
        createPiece("straight-full", { free: { x: 20, y: 0, heading: 0 } }),
      ],
    };
    const layout = analyzeTrack(track).layout;
    expect(layout.closure.closed).toBe(false);
    expect(layout.closure.loops).toBe(0);
  });

  it("正常首尾相接的闭环仍然闭合", () => {
    // 复用已有的矩形赛道场景，确认端口合并规则收紧后真实闭环不受影响
    expect(analyzeTrack(rectangle()).layout.closure.closed).toBe(true);
  });
});

describe("头头/尾尾相接的闭合判定", () => {
  it("尾尾相接（turn=180）也算赛道连接，能形成闭环", () => {
    const base = createTrack({ startDefId: "start" });
    // 构造：起点 → 直道 → 回头直道(turn 180，尾尾相接) → 回到起点
    // 用一条短赛道验证同类型端口合并不受伪环保护误伤
    const track = {
      ...base,
      pieces: [
        base.pieces[0]!,
        createPiece("straight-full", { turn: 0 }),
        createPiece("straight-full", { turn: 180, free: { x: 60, y: 0, heading: 0 } }),
      ],
    };
    const { layout } = analyzeTrack(track);
    // 至少 second 的出口与 third 的出口应被识别为同一节点（尾尾相接）
    const joined = layout.closure.joinedPairs.some(([a, b]) => (a === 1 && b === 2) || (a === 2 && b === 1));
    expect(joined).toBe(true);
  });
});

describe("布局缓存", () => {
  it("同一 track 引用重复 buildLayout 复用结果，不同 track 各自独立", () => {
    const track = withPieces("start", "straight-full");
    const first = buildLayout(track);
    expect(buildLayout(track)).toBe(first);
    const changed = { ...track, pieces: [...track.pieces] };
    expect(buildLayout(changed)).not.toBe(first);
  });

  it("自定义 lookup 不进入缓存，避免依赖非稳定函数引用", () => {
    const track = withPieces("start", "straight-full");
    const custom = (id: string) => getPieceDef(id);
    expect(buildLayout(track, custom)).not.toBe(buildLayout(track, custom));
  });
});
