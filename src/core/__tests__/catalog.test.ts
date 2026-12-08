import { describe, expect, it } from "vitest";
import { getCatalog, getPieceDef, getQuickPieces } from "../catalog";
import { pieceDefSchema } from "../model/schema";

/** 竞品截图「五轨模块」面板中的 45 个模块名称 */
const COMPETITOR_NAMES = [
  "1/4直道", "1/2直道", "全长直道", "起点 Start", "100mm直道",
  "45°弯道", "90°弯道",
  "波浪道", "闪电道", "数码弯道", "葫芦道",
  "坡头", "9°马鞍", "11°马鞍", "龙背",
  "20°坡道", "20°直道", "20°弯道", "大山瀑布坡",
  "30°坡道", "30°直道", "30°弯道", "小 a-b",
  "45°坡道", "45°直道", "45°弯道", "大AB",
  "60°坡道", "60°直道", "60°弯道", "立交换道器",
  "1/2顺上旋", "1/2顺下旋", "1/2逆上旋", "1/2逆下旋",
  "立体波浪", "1/3立体波浪", "彩虹换道器", "闪电飞龙换道器",
  "地面断崖", "15cm 断崖", "30cm 断崖", "大山",
  "XL马鞍", "S坡",
];

describe("五轨零件目录", () => {
  const catalog = getCatalog(5);

  it("包含竞品面板中的全部 45 个模块名称", () => {
    const names = new Set(catalog.map((def) => def.name));
    const missing = COMPETITOR_NAMES.filter((name) => !names.has(name));
    expect(missing).toEqual([]);
    expect(COMPETITOR_NAMES).toHaveLength(45);
  });

  it("每个模块定义都符合数据结构", () => {
    for (const def of catalog) {
      expect(() => pieceDefSchema.parse(def), def.id).not.toThrow();
    }
  });

  it("id 唯一", () => {
    const ids = catalog.map((def) => def.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("圆弧模块的中心线长度与半径、角度一致", () => {
    for (const def of catalog) {
      if (def.special || def.path.kind !== "arc") continue;
      const expected = def.path.radius * ((def.path.angle * Math.PI) / 180);
      expect(def.length, def.id).toBeCloseTo(expected, 0);
    }
  });

  it("快捷栏包含起点、全长直道、90° 弯道、坡头、波浪道", () => {
    expect(getQuickPieces(5).map((def) => def.name)).toEqual([
      "起点 Start",
      "全长直道",
      "90°弯道",
      "坡头",
      "波浪道",
    ]);
  });

  it("规范内模块的官方圈长使用规范值", () => {
    const lap = (id: string) => getPieceDef(id)?.lapLength;
    expect(lap("straight-full")).toBe(6);
    expect(lap("corner-45")).toBe(2.46);
    expect(lap("corner-90")).toBe(4.92);
    expect(lap("lane-changer")).toBe(12);
    expect(lap("slope-full-up")).toBe(6);
  });

  it("坡头的坡尾高差相反", () => {
    const up = getPieceDef("slope-full-up");
    const down = getPieceDef("slope-full-down");
    expect(up?.height.kind === "slope" && up.height.rise).toBe(75);
    expect(down?.height.kind === "slope" && down.height.rise).toBe(-75);
  });

  it("马鞍是单峰起伏，龙背是三连坡，峰值高度参考昆仑四驱赛道数据库", () => {
    const saddle = getPieceDef("saddle-9");
    expect(saddle?.height).toEqual({ kind: "hump", height: 150, peaks: 1 });
    const xlSaddle = getPieceDef("xl-saddle");
    expect(xlSaddle?.height).toEqual({ kind: "hump", height: 300, peaks: 1 });
    const dragonback = getPieceDef("dragonback");
    expect(dragonback?.height).toEqual({ kind: "profile", samples: [0, 75, 0, 75, 0, 75, 0] });
  });

  it("彩虹换道器：180° 掉头占地，分层车道由专用生成器提供", () => {
    const rainbow = getPieceDef("rainbow-changer");
    expect(rainbow?.path).toEqual({ kind: "arc", radius: 60, angle: 180 });
    expect(rainbow?.height).toEqual({ kind: "flat" });
    expect(rainbow?.special).toBe("rainbow");
  });
});
