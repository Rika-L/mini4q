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
  roadColor,
  startLaneColor,
  WALL_HEIGHT,
  type Face,
} from "./geometry";
import type { TrackLayout } from "@/core/geom";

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
    const { faces } = facesOfTrack("start", "corner-90", "bank-30");
    for (const face of facesOf("road", faces)) expect(normalY(face)).toBeGreaterThan(0);
  });

  it("坐标从厘米/毫米换算成米，并让 y 轴向上", () => {
    const { faces, bounds } = facesOfTrack("start");
    const road = facesOf("road", faces);
    const xs = road.flatMap((face) => face.points.map((p) => p[0]));
    const zs = road.flatMap((face) => face.points.map((p) => p[2]));
    // 起点入口在 (0, 0)，沿 +x 延伸 60 cm：x 跨度约 0.6 米，横向宽度 0.6 米
    expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(0.6, 1);
    expect(Math.max(...zs) - Math.min(...zs)).toBeCloseTo(0.6, 1);
    expect(Math.min(...zs)).toBeLessThan(-0.1);
    expect(bounds.maxX).toBeCloseTo(0.6, 1);
  });

  it("最外侧底座落到地面，抬高的模块露出整段侧面", () => {
    const flat = facesOfTrack("start");
    expect(Math.min(...ys(facesOf("base", flat.faces)))).toBeCloseTo(-ROAD_THICKNESS, 4);
    const raised = facesOfTrack("start", "bank-30", "straight-full");
    expect(Math.max(...ys(facesOf("base", raised.faces)))).toBeGreaterThan(0.1);
  });

  it("高度按 HEIGHT_SCALE 放大，上坡顶点明显高于地面", () => {
    const { faces } = facesOfTrack("start", "bank-30");
    // 30°横坡的外侧车道再抬高 0.3 m × sin30°，与中心线抬升叠加
    expect(Math.max(...ys(facesOf("road", faces)))).toBeCloseTo(
      (160.77 / 1000) * HEIGHT_SCALE + 0.3 * Math.sin(Math.PI / 6) * ROLL_SCALE,
      2,
    );
  });

  it("横坡的横向高差不参与高度放大", () => {
    const { faces } = facesOfTrack("start", "bank-corner-45");
    // 昆仑横坡弯道的最高路面为 0，剖面最低 -52.43 mm；五轨总宽 59 cm
    const bank = (0.59 / 2) * Math.sin(Math.PI / 4) * ROLL_SCALE;
    const dip = (-52.43 / 1000) * HEIGHT_SCALE;
    expect(Math.max(...ys(facesOf("road", faces)))).toBeCloseTo(bank, 2);
    expect(Math.min(...ys(facesOf("road", faces)))).toBeCloseTo(dip - bank, 2);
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
    const { labels } = facesOfTrack("start", "bank-30", "xl-saddle");
    expect(labels.map((label) => label.text)).toEqual(["30°坡道", "XL马鞍"]);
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
      const mid = Math.floor(zs.length / 2);
      expect(zs[mid]).toBeGreaterThan(350);
      expect(zs[mid]).toBeGreaterThan(zs[mid - 1]!);
      expect(zs[mid]).toBeGreaterThan(zs[mid + 1]!);
    }
    // 四条高架车道在拱顶按车道顺序排列；贴地车道从另一侧穿过，不参与这个排序
    const laneXs = elevated.map((surface) => surface.centerline[Math.floor(surface.centerline.length / 2)]!.x);
    for (let lane = 1; lane < laneXs.length; lane++) expect(laneXs[lane]!).toBeGreaterThan(laneXs[lane - 1]!);
    const segmentCount = elevated[0]!.centerline.length - 1;
    for (let lane = 0; lane < elevated.length - 1; lane++) {
      expect(elevated[lane]!.left).toBe(elevated[lane + 1]!.right);
      for (let segment = 0; segment < segmentCount; segment++) {
        const a = road[lane * segmentCount + segment]!;
        const b = road[(lane + 1) * segmentCount + segment]!;
        for (let axis = 0; axis < 3; axis++) {
          expect(a.points[0]![axis]).toBeCloseTo(b.points[1]![axis], 8);
          expect(a.points[3]![axis]).toBeCloseTo(b.points[2]![axis], 8);
        }
      }
    }
    const selected = buildTrackMesh(buildTrackFaces(layout, "height"), pieceUid).selected!;
    expect(new Set(selected.colors).size).toBeGreaterThan(3);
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

  it.each([false, true])("彩虹换道器在旋转及镜像下按端口局部方向换道（flip=%s）", (flip) => {
    const track = trackOf("rainbow-changer");
    const piece = buildLayout({ ...track, pieces: [{ ...track.pieces[0]!, flip, autoTurn: false, turn: 37 }] }).pieces[0]!;
    const laneWidth = track.rails === 5 ? 11.8 : 7.2;
    const atPort = (port: typeof piece.entry, offset: number) => {
      const angle = ((port.heading + 90) * Math.PI) / 180;
      return [port.x + Math.cos(angle) * offset, port.y + Math.sin(angle) * offset];
    };
    for (const [lane, surface] of piece.samples.surfaces!.entries()) {
      const entryOffset = (lane - 2) * laneWidth;
      const exitOffset = (((lane + 1) % 5) - 2) * laneWidth;
      for (const [trace, boundary] of [[surface.centerline, 0], [surface.right, -0.5], [surface.left, 0.5]] as const) {
        const start = trace[0]!;
        const end = trace.at(-1)!;
        const [x0, y0] = atPort(piece.entry, entryOffset + boundary * laneWidth);
        const [x1, y1] = atPort(piece.exit, exitOffset + boundary * laneWidth);
        expect(start.x).toBeCloseTo(x0, 8);
        expect(start.y).toBeCloseTo(y0, 8);
        expect(end.x).toBeCloseTo(x1, 8);
        expect(end.y).toBeCloseTo(y1, 8);
      }
    }
  });
});

describe("3D 配色", () => {
  it("损坏的模块定义按普通平路取色，不让路面构建抛错", () => {
    for (const bad of [null, undefined, 42, {}, { id: "straight-full" }]) {
      expect(() => roadColor(bad as never, "flat" as never, "height", 0, 1, 0, 5)).not.toThrow();
      const color = roadColor(bad as never, "flat" as never, "height", 0, 1, 0, 5);
      expect(typeof color).toBe("string");
      expect(color).toMatch(/^#[0-9a-f]{6}$/i);
    }
  });

  it("家族色模式对损坏的 tone 回退有效颜色，不返回 undefined 或原型链成员", () => {
    const def = { id: "straight-full", height: { kind: "flat" } } as never;
    for (const bad of [null, undefined, 42, "bad", {}, "constructor"]) {
      const color = roadColor(def, bad as never, "family", 0, 1, 0, 5);
      expect(typeof color).toBe("string");
      expect(color).toMatch(/^#[0-9a-f]{6}$/i);
    }
    expect(roadColor(def, "slope" as never, "family", 0, 1, 0, 5)).toBe("#fde68a");
  });

  it("平路始终米白，坡道从米白渐变到黄色", () => {
    const flat = facesOfTrack("start", "straight-full");
    const straight = facesOf("road", flat.faces).filter((face) => face.pieceUid === flat.layout.pieces[1]!.piece.uid);
    expect(new Set(straight.map((face) => face.color))).toEqual(new Set(["#f6f5f0"]));

    const slope = facesOfTrack("start", "bank-30");
    const slopeRoad = facesOf("road", slope.faces).filter((face) => face.pieceUid === slope.layout.pieces[1]!.piece.uid);
    const colors = new Set(slopeRoad.map((face) => face.color));
    // 昆仑剖面入口有一段平地，因此第一块路面仍是米白，坡顶渐变到家族色
    expect(colors.size).toBeGreaterThan(2);
    expect(slopeRoad[0]!.color).toBe("#f6f5f0");
    expect(slopeRoad.at(-1)!.color).not.toBe("#f6f5f0");
    expect(mixColor("#f6f5f0", "#e4d85b", 1)).toBe("#e4d85b");
  });

  it("起点模块按车道依次铺白、黄、红、蓝、绿", () => {
    const { faces } = facesOfTrack("start");
    expect(new Set(facesOf("road", faces).map((face) => face.color)).size).toBe(5);
    expect([0, 1, 2, 3, 4].map((lane) => startLaneColor(lane, 5).toLowerCase())).toEqual([
      "#f7f6f2",
      "#e9d965",
      "#e97075",
      "#60a7de",
      "#69b890",
    ]);
    const validColors = new Set(["#f7f6f2", "#e9d965", "#e97075", "#60a7de", "#69b890"]);
    for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, -1]) {
      for (const color of [startLaneColor(bad, 5), startLaneColor(2, bad)]) {
        expect(validColors.has(color.toLowerCase())).toBe(true);
      }
    }
    // 家族色模式同样保留起点语义色
    const family = buildTrackFaces(buildLayout(trackOf("start")), "family");
    expect(new Set(facesOf("road", family.faces).map((face) => face.color)).size).toBe(5);
  });

  it("平路米白，家族色模式使用家族色", () => {
    const flat = facesOfTrack("start", "straight-full");
    const straight = facesOf("road", flat.faces).filter((face) => face.pieceUid === flat.layout.pieces[1]!.piece.uid);
    expect(new Set(straight.map((face) => face.color))).toEqual(new Set(["#f6f5f0"]));

    const layout = buildLayout(trackOf("start", "bank-30"));
    const family = buildTrackFaces(layout, "family");
    const slope = facesOf("road", family.faces).filter((face) => face.pieceUid === layout.pieces[1]!.piece.uid);
    expect(new Set(slope.map((face) => face.color))).toEqual(new Set(["#fdba74"]));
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

describe("损坏桥形模块的几何构建", () => {
  it("边缘采样缺失时不抛错且不生成支柱", () => {
    const sample = (y: number) => ({
      x: 0, y, z: 10, roll: 0, lateralOffsetCm: 0,
      heading: 0, bank: 0, distance: y, lateralOffset: 0,
    });
    const centerline = [0, 100, 200, 300].map(sample);
    const edge = [0, 100, 200, 300].map((y) => ({ ...sample(y), lateralOffsetCm: 20 }));
    const surface = { centerline, left: edge, right: edge.map((point) => ({ ...point, lateralOffsetCm: -20 })) };
    const def = {
      id: "hump-straight", tone: "slope", name: "拱桥", challenge: false,
      height: { kind: "hump", peakMm: 100 },
    };
    const piece = {
      piece: { uid: "broken-bridge", id: "hump-straight" },
      def,
      // Custom surfaces keep the lane loop valid; the whole-piece edge arrays
      // are deliberately truncated to exercise the bridge pillar lookup.
      samples: { centerline, left: [sample(0)], right: [sample(0)], surfaces: [surface] },
      entry: { x: 0, y: 0, z: 0, heading: 0 },
    };
    const layout = { pieces: [piece], trackWidth: 50 } as unknown as TrackLayout;

    const faces = buildTrackFaces(layout, "height");
    expect(faces.faces.length).toBeGreaterThan(0);
    expect(faces.faces.filter((face) => face.type === "pillar")).toHaveLength(0);
  });
});

describe("损坏采样数据的几何构建", () => {
  it.each([Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY])(
    "中心线高度为非有限值 %s 时跳过该模块，不生成损坏面",
    (badZ) => {
      const sample = (y: number, z = 0) => ({
        x: 0,
        y,
        z,
        roll: 0,
        lateralOffsetCm: 0,
        heading: 0,
        bank: 0,
        distance: y,
        lateralOffset: 0,
      });
      const centerline = [sample(0), sample(100, badZ), sample(200)];
      const def = {
        id: "straight-full",
        tone: "flat",
        name: "测试直道",
        challenge: false,
        height: { kind: "flat" },
      };
      const piece = {
        piece: { uid: "non-finite-sample" },
        def,
        samples: { centerline, left: centerline, right: centerline },
        entry: { x: 0, y: 0, z: 0, heading: 0 },
      };
      const layout = { pieces: [piece], trackWidth: 50 } as unknown as TrackLayout;

      const faces = buildTrackFaces(layout, "height");

      expect(faces.faces).toHaveLength(0);
      expect(faces.labels).toHaveLength(0);
      expect(faces.bounds).toEqual({ minX: 0, maxX: 0, minZ: 0, maxZ: 0, maxY: 0 });
    },
  );

  it("损坏的分层 surface 元素会被安全跳过", () => {
    const sample = (y: number) => ({
      x: 0,
      y,
      z: 0,
      roll: 0,
      lateralOffsetCm: 0,
      heading: 0,
      bank: 0,
      distance: y,
      lateralOffset: 0,
    });
    const centerline = [sample(0), sample(100), sample(200)];
    const def = {
      id: "straight-full", tone: "flat", name: "损坏分层", challenge: false,
      height: { kind: "flat" },
    };
    const piece = {
      piece: { uid: "bad-surface" },
      def,
      samples: { centerline, left: centerline, right: centerline, surfaces: [null] },
      entry: { x: 0, y: 0, z: 0, heading: 0 },
    };
    const layout = { pieces: [piece], trackWidth: 50 } as unknown as TrackLayout;

    expect(() => buildTrackFaces(layout, "height")).not.toThrow();
    const result = buildTrackFaces(layout, "height");
    expect(result.faces).toEqual([]);
    expect(result.labels).toEqual([]);
    expect(result.bounds).toEqual({ minX: 0, maxX: 0, minZ: 0, maxZ: 0, maxY: 0 });
  });
});

describe("损坏布局数据的几何构建", () => {
  it("模块缺少采样数据时安全跳过，不让整条赛道构建抛错", () => {
    const def = {
      id: "straight-full", tone: "flat", name: "损坏直道", challenge: false,
      height: { kind: "flat" },
    };
    const broken = {
      piece: { uid: "broken" }, def,
      samples: {}, entry: { x: 0, y: 0, z: 0, heading: 0 },
    };
    const layout = { pieces: [broken], trackWidth: 50 } as unknown as TrackLayout;

    expect(() => buildTrackFaces(layout, "height")).not.toThrow();
    const result = buildTrackFaces(layout, "height");
    expect(result.faces).toEqual([]);
    expect(result.labels).toEqual([]);
    expect(result.bounds).toEqual({ minX: 0, maxX: 0, minZ: 0, maxZ: 0, maxY: 0 });
  });
});

describe("墙厚接近车道宽度的几何构建", () => {
  it("车道宽度等于墙厚时不会生成非有限顶点", () => {
    const sample = (y: number, offsetCm: number) => ({
      x: 0, y, z: 0, roll: 0, lateralOffsetCm: offsetCm,
      heading: 0, bank: 0, distance: y, lateralOffset: 0,
    });
    const centerline = [sample(0, 0), sample(100, 0), sample(200, 0)];
    const left = [sample(0, 1), sample(100, 1), sample(200, 1)];
    const right = [sample(0, -1), sample(100, -1), sample(200, -1)];
    const def = {
      id: "straight-full", tone: "flat", name: "窄直道", challenge: false,
      height: { kind: "flat" },
    };
    const piece = {
      piece: { uid: "narrow-track" }, def,
      samples: { centerline, left, right },
      entry: { x: 0, y: 0, z: 0, heading: 0 },
    };
    // 5 车道、2.5 cm 赛道宽度：每车道 0.5 cm，正好等于墙厚。
    const layout = { pieces: [piece], trackWidth: 2.5 } as unknown as TrackLayout;

    const { faces, bounds } = buildTrackFaces(layout, "height");

    expect(faces.length).toBeGreaterThan(0);
    for (const face of faces) {
      for (const point of face.points) {
        for (const coordinate of point) expect(Number.isFinite(coordinate)).toBe(true);
      }
    }
    for (const value of Object.values(bounds)) expect(Number.isFinite(value)).toBe(true);
  });
});

describe("损坏面集合的网格构建", () => {
  const point = (x: number): [number, number, number] => [x, 0, 0];

  it("非数组面与高亮集合不会中断网格构建", () => {
    const faces = {
      faces: { length: 1, 0: null },
      labels: [],
      archUids: { has: () => false },
      bounds: { minX: 0, maxX: 0, minZ: 0, maxZ: 0, maxY: 0 },
    } as unknown as ReturnType<typeof buildTrackFaces>;

    expect(() => buildTrackMesh(faces, null)).not.toThrow();
    expect(() => buildTrackMesh(faces, null, ["a"])).not.toThrow();
    const mesh = buildTrackMesh(faces, null);
    expect(mesh.road.indices).toHaveLength(0);
    expect(mesh.selected).toBeNull();
  });

  it("面点或面类型损坏时安全跳过，不生成非有限顶点", () => {
    const good: Face = {
      type: "road", pieceUid: "good", color: "#ffffff",
      points: [point(0), point(1), point(2), point(3)],
    };
    const faces = {
      faces: [
        null,
        { ...good, points: null },
        { ...good, points: [point(0), null, point(2), point(3)] },
        { ...good, color: null },
        { ...good, type: "unknown" },
        good,
      ],
      labels: [],
      archUids: new Set<string>(),
      bounds: { minX: 0, maxX: 3, minZ: 0, maxZ: 0, maxY: 0 },
    } as unknown as ReturnType<typeof buildTrackFaces>;

    expect(() => buildTrackMesh(faces, null)).not.toThrow();
    const mesh = buildTrackMesh(faces, null);
    expect(mesh.road.indices).toHaveLength(6);
    for (const value of mesh.road.positions) expect(Number.isFinite(value)).toBe(true);
  });
});
