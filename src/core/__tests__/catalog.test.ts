import { describe, expect, it } from "vitest";
import { getCatalog, getPieceDef, getQuickPieces, isStartPiece } from "../catalog";
import { KUNLUN_PIECES } from "../catalog/kunlun-map";
import { normalizeAngle } from "../geom/math";
import { advance, originPose } from "../geom/sample";
import { pieceDefSchema } from "../model/schema";

const knownKunlunIds = new Set(Object.keys(KUNLUN_PIECES));

describe("五轨零件目录", () => {
  const catalog = getCatalog(5);
  const specOf = (defId: string) => {
    const def = getPieceDef(defId)!;
    return KUNLUN_PIECES[def.kunlunId!]!;
  };

  it("覆盖昆仑五轨数据库的 45 个模块、1 个扩展起点与 1 个日本杯自制赛段", () => {
    const names = new Set(catalog.map((def) => def.name));
    const missing = Object.values(KUNLUN_PIECES).map((spec) => spec.label).filter((name) => !names.has(name));
    expect(missing).toEqual([]);
    expect(catalog).toHaveLength(47);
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

  it("占地尺寸、中心线长度和圈长逐项取自昆仑原始数据", () => {
    for (const def of catalog) {
      if (def.id === "musasabi-changer") continue;
      const spec = KUNLUN_PIECES[def.kunlunId!]!;
      // 同名横坡弯道在显示层加「横坡」标识以区分，几何与源数据仍来自昆仑
      const expectedName = def.id === "bank-corner-45" ? spec.label.replace("弯道", "横坡弯") : spec.label;
      expect(def.name, def.id).toBe(expectedName);
      expect(def.size.w, def.id).toBeCloseTo(spec.lenMm / 10, 2);
      expect(def.size.h, def.id).toBeCloseTo(spec.widMm / 10, 2);
      expect(def.length, def.id).toBeCloseTo(spec.trackMm / 50, 2);
      expect(def.lapLength, def.id).toBeCloseTo(spec.trackMm / 1000, 1);
      expect(def.source, def.id).toBe("spec");
    }
  });

  it("每个模块的入口到出口位移与昆仑 out 一致", () => {
    for (const def of catalog) {
      if (def.id === "musasabi-changer") continue;
      const spec = KUNLUN_PIECES[def.kunlunId!]!;
      const exit = advance(originPose(), def, false);
      expect(exit.x, def.id).toBeCloseTo(spec.out[0] / 10, 1);
      expect(exit.y, def.id).toBeCloseTo(spec.out[1] / 10, 1);
      expect(normalizeAngle(exit.heading), def.id).toBeCloseTo(spec.out[2], 1);
    }
  });

  it("昆仑给出 elev 剖面的模块逐点采用原始数据", () => {
    for (const def of catalog) {
      if (def.id === "musasabi-changer") continue;
      const spec = KUNLUN_PIECES[def.kunlunId!]!;
      if (!spec.elev.some((value) => Math.abs(value) > 1e-6) || def.id === "rainbow-changer") continue;
      expect(def.height.kind, def.id).toBe("profile");
      if (def.height.kind === "profile") expect(def.height.samples).toEqual(spec.elev);
    }
  });

  it("快捷栏包含起点、全长直道、90° 弯道、30°坡道、波浪道", () => {
    expect(getQuickPieces(5).map((def) => def.name)).toEqual([
      "起点 Start",
      "起点 120 Start 120",
      "全长直道",
      "90°弯道",
      "30°坡道",
      "波浪道",
    ]);
  });

    it("快捷栏返回副本，调用方修改不影响后续读取", () => {
      const first = getQuickPieces(5);
      first.pop();
      expect(getQuickPieces(5)).toHaveLength(6);
      expect(getQuickPieces(3)).toEqual([]);
    });

  it("120cm 起点由 60cm 起点延长一倍，并标注为编辑器扩展", () => {
    const def = getPieceDef("start-120")!;
    expect(def.name).toBe("起点 120 Start 120");
    expect(def.size).toEqual({ w: 120, h: 59 });
    expect(def.length).toBeCloseTo(120, 2);
    expect(def.lapLength).toBeCloseTo(6, 2);
    expect(def.note).toContain("编辑器扩展零件");
    expect(isStartPiece(def.id)).toBe(true);

    const exit = advance(originPose(), def, false);
    expect(exit.x).toBeCloseTo(120, 1);
    expect(exit.y).toBeCloseTo(0, 1);
    expect(exit.heading).toBeCloseTo(0, 1);
  });

  it("圈长使用昆仑五车道总长", () => {
    expect(getPieceDef("straight-full")?.lapLength).toBeCloseTo(6, 2);
    expect(getPieceDef("corner-45")?.lapLength).toBeCloseTo(2.38, 2);
    expect(getPieceDef("corner-90")?.lapLength).toBeCloseTo(4.75, 2);
    expect(getPieceDef("overpass-changer")?.lapLength).toBeCloseTo(12.2, 2);
    expect(getPieceDef("bank-30")?.lapLength).toBeCloseTo(3.14, 2);
  });

  it("坡道的高度剖面与横坡角度取自昆仑数据库", () => {
    const ramp = getPieceDef("bank-30");
    expect(ramp?.height.kind).toBe("profile");
    expect(ramp?.height.kind === "profile" && ramp.height.samples.at(-1)).toBe(160.77);
    expect(ramp?.roll).toEqual({ from: 0, to: 30 });
    expect(ramp?.kunlunId).toBe("slope-30");
  });

  it("每个零件都对应一个昆仑五轨模块", () => {
    for (const def of catalog) {
      if (def.id === "musasabi-changer") {
        expect(def.kunlunId).toBeUndefined();
        continue;
      }
      expect(def.kunlunId, def.id).toBeTruthy();
      expect(knownKunlunIds.has(def.kunlunId!)).toBe(true);
    }
  });

  it("马鞍与龙背采用昆仑高度剖面", () => {
    expect(getPieceDef("saddle-9")?.height).toEqual({ kind: "profile", samples: specOf("saddle-9").elev });
    expect(getPieceDef("xl-saddle")?.height).toEqual({ kind: "profile", samples: specOf("xl-saddle").elev });
    expect(getPieceDef("dragonback")?.height).toEqual({ kind: "profile", samples: specOf("dragonback").elev });
  });

  it("彩虹换道器：180° 掉头占地，分层车道由专用生成器提供", () => {
    const rainbow = getPieceDef("rainbow-changer");
    expect(rainbow?.path).toEqual({ kind: "arc", radius: 60, angle: 180 });
    expect(rainbow?.height).toEqual({ kind: "flat" });
    expect(rainbow?.special).toBe("rainbow");
  });

  it("飞鼠换道器：日本杯自制赛段，长度为 3 个标准块", () => {
    const musasabi = getPieceDef("musasabi-changer");
    expect(musasabi?.name).toBe("飞鼠换道器");
    expect(musasabi?.source).toBe("estimate");
    expect(musasabi?.special).toBe("musasabi");
    expect(musasabi?.size).toEqual({ w: 360, h: 59 });
    expect(musasabi?.note).toContain("360 cm");
  });
});

describe("零件名称唯一性", () => {
  it("模块库里没有同名零件，避免用户混淆", () => {
    const names = new Set<string>();
    for (const def of getCatalog(5)) {
      expect(names.has(def.name), `重复名称: ${def.name}`).toBe(false);
      names.add(def.name);
    }
  });
});
