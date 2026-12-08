import { describe, expect, it } from "vitest";
import { buildLayout } from "@/core/geom";
import { createPiece, createTrack } from "@/core/model/factory";
import {
  buildTrackFaces,
  buildTrackMesh,
  colorChannels,
  HEIGHT_SCALE,
  mixColor,
  ROAD_THICKNESS,
  ROLL_SCALE,
  startLaneColor,
  WALL_HEIGHT,
  type Face,
} from "./geometry";

function trackOf(...defIds: string[]) {
  const base = createTrack();
  return { ...base, pieces: defIds.map((defId) => createPiece(defId)) };
}

function facesOfTrack(...defIds: string[]) {
  const layout = buildLayout(trackOf(...defIds));
  return { layout, ...buildTrackFaces(layout, "height") };
}

const facesOf = (type: Face["type"], faces: Face[]) => faces.filter((face) => face.type === type);
const ys = (faces: Face[]) => faces.flatMap((face) => face.points.map((p) => p[1]));

/** 面的法线在 y 轴上的分量（前两个三角形共用的叉积） */
function normalY(face: Face): number {
  const [a, b, c] = face.points;
  const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const v = [c[0] - b[0], c[1] - b[1], c[2] - b[2]];
  return u[2] * v[0] - u[0] * v[2];
}

describe("3D 面模型", () => {
  it("直道生成路面、矮墙、墙顶线、底座和起跑线", () => {
    const { faces } = facesOfTrack("start", "straight-full");
    for (const type of ["road", "wall", "rail", "base", "paint"] as const) {
      expect(facesOf(type, faces).length, type).toBeGreaterThan(0);
    }
    // 没有起伏的模块不生成桥面底板与支柱
    expect(facesOf("underside", faces)).toHaveLength(0);
    expect(facesOf("pillar", faces)).toHaveLength(0);
  });

  it("每个采样区间有五条车道带和六道墙，底座只在最外侧", () => {
    const { faces } = facesOfTrack("straight-full");
    const roadCount = facesOf("road", faces).length;
    // 每面墙有两个竖直面，六道墙共 12 个竖直面；墙顶线每面墙一条
    expect(facesOf("wall", faces).length).toBe((roadCount * 12) / 5);
    expect(facesOf("rail", faces).length).toBe((roadCount * 6) / 5);
    expect(facesOf("base", faces).length).toBe((roadCount * 2) / 5);
  });

  it("矮墙高出路面 50 mm，不参与高度放大", () => {
    const { faces } = facesOfTrack("start");
    const walls = facesOf("wall", faces);
    expect(Math.max(...ys(walls))).toBeCloseTo(WALL_HEIGHT, 3);
    expect(Math.min(...ys(walls))).toBeGreaterThanOrEqual(-0.001);
    expect(Math.max(...ys(facesOf("rail", faces)))).toBeCloseTo(WALL_HEIGHT, 3);
  });

  it("路面法线朝上", () => {
    const { faces } = facesOfTrack("start", "corner-90", "slope-full-up");
    for (const face of facesOf("road", faces)) expect(normalY(face)).toBeGreaterThan(0);
  });

  it("坐标从厘米/毫米换算成米，并让 y 轴向上", () => {
    const { faces, bounds } = facesOfTrack("start");
    const road = facesOf("road", faces);
    const xs = road.flatMap((face) => face.points.map((p) => p[0]));
    const zs = road.flatMap((face) => face.points.map((p) => p[2]));
    // 起点入口在 (0, 0)，沿 +x 延伸：x 跨度约 1.2 米，横向宽度 0.6 米
    expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(1.2, 1);
    expect(Math.max(...zs) - Math.min(...zs)).toBeCloseTo(0.6, 1);
    expect(Math.min(...zs)).toBeLessThan(-0.1);
    expect(bounds.maxX).toBeCloseTo(1.2, 1);
  });

  it("最外侧底座落到地面，抬高的模块露出整段侧面", () => {
    const flat = facesOfTrack("start");
    expect(Math.min(...ys(facesOf("base", flat.faces)))).toBeCloseTo(-ROAD_THICKNESS, 4);
    const raised = facesOfTrack("start", "slope-full-up", "straight-full");
    expect(Math.max(...ys(facesOf("base", raised.faces)))).toBeGreaterThan(0.1);
  });

  it("高度按 HEIGHT_SCALE 放大，上坡顶点明显高于地面", () => {
    const { faces } = facesOfTrack("start", "slope-full-up");
    expect(Math.max(...ys(facesOf("road", faces)))).toBeCloseTo((75 / 1000) * HEIGHT_SCALE, 2);
  });

  it("横坡的横向高差不参与高度放大", () => {
    const { faces } = facesOfTrack("start", "bank-corner-45");
    // 五轨总宽 60 cm，45° 横坡下外侧车道边缘的横向高差约 0.3 × sin45° 米
    const expected = 0.3 * Math.sin(Math.PI / 4) * ROLL_SCALE;
    expect(Math.max(...ys(facesOf("road", faces)))).toBeCloseTo(expected, 2);
    expect(Math.min(...ys(facesOf("road", faces)))).toBeCloseTo(-expected, 2);
  });

  it("桥形模块离地后生成底板和支柱，直道没有", () => {
    const bridge = facesOfTrack("start", "xl-saddle");
    expect(facesOf("underside", bridge.faces).length).toBeGreaterThan(0);
    // 两侧各一根方柱，每根四个侧面
    expect(facesOf("pillar", bridge.faces).length).toBe(8);
    const flat = facesOfTrack("start", "straight-full");
    expect(facesOf("pillar", flat.faces)).toHaveLength(0);
  });

  it("难点模块带名称标注锚点", () => {
    const { labels } = facesOfTrack("start", "slope-full-up", "xl-saddle");
    expect(labels.map((label) => label.text)).toEqual(["坡头", "XL马鞍"]);
    for (const label of labels) expect(label.anchor[1]).toBeGreaterThan(WALL_HEIGHT);
  });

  it("彩虹换道器：4 条车道翻过高拱、1 条车道贴地穿过，入口出口都在地面", () => {
    const { faces, layout } = facesOfTrack("rainbow-changer");
    const road = facesOf("road", faces);
    const pieceUid = layout.pieces[0]!.piece.uid;
    // 拱顶约 500 mm × 放大倍数
    expect(Math.max(...ys(road))).toBeGreaterThan(0.9);
    expect(Math.min(...ys(road))).toBeGreaterThanOrEqual(-0.001);
    // 恰好 5 条车道：4 条翻拱 + 1 条贴地，不会把单条车道再切成细条
    const surfaces = layout.pieces[0]!.samples.surfaces!;
    expect(surfaces).toHaveLength(5);
    const elevated = surfaces.slice(0, 4);
    const lower = surfaces[4]!;
    expect(Math.max(...lower.centerline.map((s) => s.z))).toBe(0);
    for (const surface of elevated) {
      const zs = surface.centerline.map((s) => s.z);
      // 入口贴地、中间到拱顶、出口回到地面
      expect(zs[0]).toBe(0);
      expect(zs.at(-1)).toBe(0);
      expect(Math.max(...zs)).toBeGreaterThan(420);
      // 拱腿是平滑的斜坡：坡度先缓后陡再放缓，每段的坡度变化连续，不会出现竖直的「梳齿」
      const slopes: number[] = [];
      for (let i = 1; i < zs.length; i++) {
        const a = surface.centerline[i - 1]!;
        const b = surface.centerline[i]!;
        // z 是毫米、平面是厘米：换算成同一单位后再求坡度
        slopes.push(b.z / 10 / Math.hypot(b.x - a.x, b.y - a.y) - a.z / 10 / Math.hypot(b.x - a.x, b.y - a.y));
      }
      expect(Math.max(...slopes.map(Math.abs))).toBeLessThan(1.8);
      for (let i = 1; i < slopes.length; i++) {
        expect(Math.abs(slopes[i]! - slopes[i - 1]!)).toBeLessThan(0.25);
      }
      // 拱顶最外侧车道比中间车道低，横截面是圆润穹面
    }
    const top = (surface: typeof lower) => surface.centerline[Math.floor(surface.centerline.length / 2)]!.z;
    expect(top(elevated[0]!)).toBeLessThan(top(elevated[1]!));
    expect(top(elevated[3]!)).toBeLessThan(top(elevated[2]!));
    expect(Math.min(...ys(road))).toBeGreaterThanOrEqual(-0.001);
    // 下层车道贴地：有一部分路面始终在地面高度
    const ground = road.filter((face) => Math.max(...face.points.map((p) => p[1])) < 0.02);
    expect(ground.length).toBeGreaterThan(road.length / 8);
    expect(facesOf("underside", faces).length).toBeGreaterThan(0);
    // 分层零件不生成落到地面的底座和支柱
    expect(facesOf("base", faces)).toHaveLength(0);
    expect(facesOf("pillar", faces)).toHaveLength(0);
    // 拱面不砌墙，只用白色分隔线区分车道
    expect(facesOf("wall", faces)).toHaveLength(0);
    expect(facesOf("paint", faces).length).toBeGreaterThan(0);
    expect(layout.pieces[0]!.exit.z).toBe(0);
    expect(layout.pieces[0]!.entry.z).toBe(0);
    expect(faces.every((face) => face.pieceUid === pieceUid)).toBe(true);
  });
});

describe("3D 配色", () => {
  it("平路始终米白，坡道从米白渐变到黄色", () => {
    const flat = facesOfTrack("start", "straight-full");
    const straight = facesOf("road", flat.faces).filter((face) => face.pieceUid === flat.layout.pieces[1]!.piece.uid);
    expect(new Set(straight.map((face) => face.color))).toEqual(new Set(["#f6f5f0"]));

    const slope = facesOfTrack("start", "slope-full-up");
    const slopeRoad = facesOf("road", slope.faces).filter((face) => face.pieceUid === slope.layout.pieces[1]!.piece.uid);
    const colors = new Set(slopeRoad.map((face) => face.color));
    expect(colors.size).toBeGreaterThan(2);
    // 入口段接近米白，坡顶接近黄色
    // 采样 24 段：入口段的平均高度是峰值的 1/48，坡顶段是 47/48
    expect(slopeRoad[0]!.color).toBe(mixColor("#f6f5f0", "#e4d85b", 1 / 48));
    expect(slopeRoad.at(-1)!.color).toBe(mixColor("#f6f5f0", "#e4d85b", 47 / 48));
  });

  it("起点模块按车道做彩虹色", () => {
    const { faces } = facesOfTrack("start");
    expect(new Set(facesOf("road", faces).map((face) => face.color)).size).toBe(5);
    expect(startLaneColor(0, 5)).not.toBe(startLaneColor(4, 5));
  });

  it("放在高处的平路仍是米白，家族色模式使用家族色", () => {
    const raised = facesOfTrack("start", "slope-full-up", "straight-full");
    const straight = facesOf("road", raised.faces).filter((face) => face.pieceUid === raised.layout.pieces[2]!.piece.uid);
    expect(Math.max(...ys(straight))).toBeGreaterThan(0.1);
    expect(new Set(straight.map((face) => face.color))).toEqual(new Set(["#f6f5f0"]));

    const layout = buildLayout(trackOf("start", "slope-full-up"));
    const family = buildTrackFaces(layout, "family");
    const slope = facesOf("road", family.faces).filter((face) => face.pieceUid === layout.pieces[1]!.piece.uid);
    expect(new Set(slope.map((face) => face.color))).toEqual(new Set(["#fde68a"]));
  });

  it("颜色混合与 three.js 顶点色", () => {
    expect(mixColor("#000000", "#ffffff", 0.5)).toBe("#808080");
    const track = facesOfTrack("start", "straight-full");
    const mesh = buildTrackMesh(track, track.layout.pieces[1]!.piece.uid);
    expect(mesh.road.indices.length).toBeGreaterThan(0);
    expect(mesh.walls.indices.length).toBeGreaterThan(0);
    expect(mesh.rails.indices.length).toBeGreaterThan(0);
    expect(mesh.paint.indices.length).toBeGreaterThan(0);
    expect(mesh.selected).not.toBeNull();
    // 顶点色与位置一一对应，全部落在 0～1；米白 #f6f5f0 转成线性空间后略小于 1
    expect(mesh.road.colors.length).toBe(mesh.road.positions.length);
    expect(Math.min(...mesh.road.colors)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...mesh.road.colors)).toBeLessThanOrEqual(1);
    expect(colorChannels("#f6f5f0")[0]).toBeGreaterThan(0.9);
    expect(colorChannels("#f6f5f0")[0]).toBeLessThan(1);
    expect(colorChannels("#000000")).toEqual([0, 0, 0]);
  });
});
