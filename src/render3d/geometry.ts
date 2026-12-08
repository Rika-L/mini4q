import type { PieceLayout, TrackLayout } from "@/core/geom";
import { heightColor } from "@/render2d/height-color";
import { TONE_FILL } from "@/render2d/draw";

/**
 * 3D 几何构建：把几何内核的采样点转换成 three.js 可直接使用的三角网格。
 *
 * 坐标换算：世界平面 x/y 单位厘米、高度 z 单位毫米；three.js 的 y 轴向上，
 * 1 单位 = 1 米。因此 (x, y, z) → (x/100, z/1000, -y/100)，俯视时与 2D 画布同向。
 *
 * 立体结构（对齐参考图）：
 * - 路面是一块 35 mm 厚的白板，两侧有 50 mm 高的凸起护墙（田宫五轨规格）；
 * - 侧壁从路面一直延伸到地面，高处模块露出更多侧面，坡道因此成为实心楔形；
 * - 坡道表面叠加横向防滑纹，让上坡/下坡一眼可辨；
 * - 横坡 roll 按左右偏移分配高度，让路面倾斜可见。
 */

/** 赛道板厚度（米）；地面平面放在 -ROAD_THICKNESS，平路也露出板边 */
export const ROAD_THICKNESS = 0.035;

/**
 * 3D 专用的高度视觉放大倍数。真实坡道高差只有 75 mm，在数米见方的场地里
 * 几乎看不出起伏；放大后上坡、下坡、立体交叉才像参考图那样一目了然。
 * 只影响 3D 顶点位置，不改变赛道数据、2D 画布和高度配色。
 */
export const HEIGHT_SCALE = 3;

/** 护墙高度（米）：田宫五轨护墙规格 50 mm，3D 里略微加高以便低角度也看得见 */
export const RAIL_HEIGHT = 0.065;

/** 护墙宽度（米） */
export const RAIL_WIDTH = 0.016;

/** 车道线与护边相对路面的抬升（米），避免共面闪烁 */
const LINE_LIFT = 0.0015;

/** 车道分隔线半宽（米） */
const LANE_LINE_HALF_WIDTH = 0.004;

/** 护边半宽（米） */
const EDGE_HALF_WIDTH = 0.012;

export type MeshColorMode = "family" | "height";

/** 一组三角网格的位置、颜色和索引 */
export interface MeshBuffers {
  positions: Float32Array;
  colors: Float32Array;
  indices: Uint32Array;
}

export interface TrackMesh {
  /** 路面、侧壁与底座（不透明） */
  road: MeshBuffers;
  /** 选中的模块路面（单独高亮） */
  selected: MeshBuffers | null;
  /** 两侧凸起护墙 */
  walls: MeshBuffers;
  /** 车道分隔线 */
  laneLines: MeshBuffers;
  /** 路面两侧的护边细线 */
  edges: MeshBuffers;
  /** 坡道表面的横向防滑纹 */
  stripes: MeshBuffers;
  /** 起点处的起跑线 */
  startLine: MeshBuffers;
}

type Vec3 = [number, number, number];
type RGB = [number, number, number];

/** three.js 顶点色按线性空间解释，把 #rrggbb 转成线性 0～1 通道 */
function colorChannels(hex: string): RGB {
  const value = Number.parseInt(hex.slice(1), 16);
  const encode = (channel: number) => {
    const srgb = channel / 255;
    return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
  };
  return [encode((value >> 16) & 255), encode((value >> 8) & 255), encode(value & 255)];
}

class MeshBuilder {
  private positions: number[] = [];
  private colors: number[] = [];
  private indices: number[] = [];

  get empty(): boolean {
    return this.indices.length === 0;
  }

  /** 追加一个四边形：a/b 在同一横截面，c/d 在下一横截面 */
  quad(a: Vec3, b: Vec3, c: Vec3, d: Vec3, color: RGB): void {
    const base = this.positions.length / 3;
    for (const point of [a, b, c, d]) {
      this.positions.push(point[0], point[1], point[2]);
      this.colors.push(...color);
    }
    this.indices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
  }

  build(): MeshBuffers {
    return {
      positions: new Float32Array(this.positions),
      colors: new Float32Array(this.colors),
      indices: new Uint32Array(this.indices),
    };
  }
}

/**
 * 采样点横向偏移后的 three.js 坐标。
 * ratio：0 = 右边缘，1 = 左边缘（可超出该范围生成护墙外侧）；
 * lift：相对该点路面高度的抬升（米）。
 */
function offsetPoint(
  left: { x: number; y: number; z: number; roll: number },
  right: { x: number; y: number; z: number },
  ratio: number,
  halfWidthCm: number,
  lift: number,
): Vec3 {
  const x = right.x + (left.x - right.x) * ratio;
  const y = right.y + (left.y - right.y) * ratio;
  const lateralCm = (ratio * 2 - 1) * halfWidthCm;
  const z = left.z + lateralCm * 10 * Math.sin((left.roll * Math.PI) / 180);
  return [x / 100, (z / 1000) * HEIGHT_SCALE + lift, -y / 100];
}

/** 把一个路面点垂直投影到地面 */
function toGround(p: Vec3): Vec3 {
  return [p[0], -ROAD_THICKNESS, p[2]];
}

function surfaceColor(piece: PieceLayout, mode: MeshColorMode, z: number): RGB {
  const hex = mode === "height" ? heightColor(z) : TONE_FILL[piece.def?.tone ?? "base"];
  return colorChannels(hex);
}

function darken(color: RGB, factor: number): RGB {
  return [color[0] * factor, color[1] * factor, color[2] * factor];
}

/** 道路主面 + 从路面延伸到地面的侧壁（实体底座） */
function addRoad(builder: MeshBuilder, piece: PieceLayout, mode: MeshColorMode, halfWidthCm: number): void {
  const { centerline, left, right } = piece.samples;
  if (centerline.length < 2) return;
  for (let i = 0; i < centerline.length - 1; i++) {
    const a = offsetPoint(left[i]!, right[i]!, 1, halfWidthCm, 0);
    const b = offsetPoint(left[i]!, right[i]!, 0, halfWidthCm, 0);
    const c = offsetPoint(left[i + 1]!, right[i + 1]!, 1, halfWidthCm, 0);
    const d = offsetPoint(left[i + 1]!, right[i + 1]!, 0, halfWidthCm, 0);
    const color = surfaceColor(piece, mode, (centerline[i]!.z + centerline[i + 1]!.z) / 2);
    builder.quad(a, b, c, d, color);

    // 侧壁一直落到地面：地面模块只露出板厚，抬高的模块露出整段侧面，坡道成为实心楔形。
    // 顶点必须按「当前截面的上/下、下一截面的上/下」传入，否则两个三角形绕序相反、
    // 法线一正一负，侧壁上会出现明暗交替的锯齿。
    // 逐段轻微交替明暗，模拟真实坡道件侧面的一排加强筋，避免一大片光滑斜面显得假。
    const raised = centerline[i]!.z > 10;
    const rib = raised && i % 2 === 0 ? 0.68 : 0.78;
    const sideColor = darken(surfaceColor(piece, mode, centerline[i]!.z), rib);
    builder.quad(a, toGround(a), c, toGround(c), sideColor);
    builder.quad(b, toGround(b), d, toGround(d), sideColor);
  }
}

/** 两侧凸起护墙：内侧面、外侧面、顶面，沿路面高度一起抬升 */
function addWalls(builder: MeshBuilder, piece: PieceLayout, halfWidthCm: number, widthM: number): void {
  const { left, right } = piece.samples;
  if (left.length < 2) return;
  const outerRatio = RAIL_WIDTH / widthM;
  const innerColor = colorChannels("#e8eef5");
  const topColor = colorChannels("#ffffff");
  const outerColor = colorChannels("#d7e0ea");

  for (const side of [0, 1]) {
    const innerR = side;
    const outerR = side === 1 ? 1 + outerRatio : -outerRatio;
    for (let i = 0; i < left.length - 1; i++) {
      const li = left[i]!;
      const ri = right[i]!;
      const lj = left[i + 1]!;
      const rj = right[i + 1]!;
      const bi = offsetPoint(li, ri, innerR, halfWidthCm, 0);
      const ti = offsetPoint(li, ri, innerR, halfWidthCm, RAIL_HEIGHT);
      const bo = offsetPoint(li, ri, outerR, halfWidthCm, 0);
      const to = offsetPoint(li, ri, outerR, halfWidthCm, RAIL_HEIGHT);
      const bj = offsetPoint(lj, rj, innerR, halfWidthCm, 0);
      const tj = offsetPoint(lj, rj, innerR, halfWidthCm, RAIL_HEIGHT);
      const boj = offsetPoint(lj, rj, outerR, halfWidthCm, 0);
      const toj = offsetPoint(lj, rj, outerR, halfWidthCm, RAIL_HEIGHT);
      builder.quad(bi, ti, bj, tj, innerColor);
      builder.quad(bo, to, boj, toj, outerColor);
      builder.quad(ti, to, tj, toj, topColor);
    }
  }
}

/** 沿路面横向比例画一条细带（车道线或护边） */
function addStrip(
  builder: MeshBuilder,
  piece: PieceLayout,
  ratio: number,
  halfWidthRatio: number,
  halfWidthCm: number,
  color: RGB,
): void {
  const { left, right } = piece.samples;
  if (left.length < 2) return;
  const lo = Math.max(0, ratio - halfWidthRatio);
  const hi = Math.min(1, ratio + halfWidthRatio);
  for (let i = 0; i < left.length - 1; i++) {
    builder.quad(
      offsetPoint(left[i]!, right[i]!, lo, halfWidthCm, LINE_LIFT),
      offsetPoint(left[i]!, right[i]!, hi, halfWidthCm, LINE_LIFT),
      offsetPoint(left[i + 1]!, right[i + 1]!, lo, halfWidthCm, LINE_LIFT),
      offsetPoint(left[i + 1]!, right[i + 1]!, hi, halfWidthCm, LINE_LIFT),
      color,
    );
  }
}

/** 坡道横向防滑纹：让上坡/下坡从任何角度都能辨认出来 */
function addSlopeStripes(builder: MeshBuilder, piece: PieceLayout, halfWidthCm: number): void {
  const kind = piece.def?.height.kind;
  if (kind !== "slope" && kind !== "hump" && kind !== "wave" && kind !== "profile") return;
  const { left, right } = piece.samples;
  const segments = left.length - 1;
  if (segments < 2) return;
  const stride = Math.max(2, Math.round(segments / 9));
  const color = colorChannels("#fffdf5");
  for (let i = 0; i < segments; i += stride) {
    builder.quad(
      offsetPoint(left[i]!, right[i]!, 0.03, halfWidthCm, LINE_LIFT * 1.6),
      offsetPoint(left[i]!, right[i]!, 0.97, halfWidthCm, LINE_LIFT * 1.6),
      offsetPoint(left[i + 1]!, right[i + 1]!, 0.03, halfWidthCm, LINE_LIFT * 1.6),
      offsetPoint(left[i + 1]!, right[i + 1]!, 0.97, halfWidthCm, LINE_LIFT * 1.6),
      color,
    );
  }
}

/** 起跑线：起点模块入口处一条深色横线 */
function addStartLine(builder: MeshBuilder, piece: PieceLayout, halfWidthCm: number): void {
  const { left, right } = piece.samples;
  if (left.length < 2) return;
  const color = colorChannels("#1e293b");
  builder.quad(
    offsetPoint(left[0]!, right[0]!, 0, halfWidthCm, LINE_LIFT * 2),
    offsetPoint(left[0]!, right[0]!, 1, halfWidthCm, LINE_LIFT * 2),
    offsetPoint(left[1]!, right[1]!, 0, halfWidthCm, LINE_LIFT * 2),
    offsetPoint(left[1]!, right[1]!, 1, halfWidthCm, LINE_LIFT * 2),
    color,
  );
}

/** 从赛道布局构建全部 3D 网格 */
export function buildTrackMesh(layout: TrackLayout, mode: MeshColorMode, selectedUid?: string | null): TrackMesh {
  const road = new MeshBuilder();
  const selected = new MeshBuilder();
  const walls = new MeshBuilder();
  const laneLines = new MeshBuilder();
  const edges = new MeshBuilder();
  const stripes = new MeshBuilder();
  const startLine = new MeshBuilder();
  const laneColor = colorChannels("#8ea0b5");
  const edgeColor = colorChannels("#f8fafc");
  const halfWidthCm = layout.trackWidth / 2;
  const widthM = layout.trackWidth / 100;
  const lineHalfRatio = LANE_LINE_HALF_WIDTH / widthM;
  const edgeHalfRatio = EDGE_HALF_WIDTH / widthM;

  layout.pieces.forEach((piece, index) => {
    if (!piece.def || piece.samples.centerline.length < 2) return;
    const isSelected = piece.piece.uid === selectedUid;
    // 选中的模块单独放到高亮网格，其他网格照常绘制
    addRoad(isSelected ? selected : road, piece, mode, halfWidthCm);
    addWalls(walls, piece, halfWidthCm, widthM);
    for (let lane = 1; lane < 5; lane++) {
      addStrip(laneLines, piece, lane / 5, lineHalfRatio, halfWidthCm, laneColor);
    }
    addStrip(edges, piece, 0, edgeHalfRatio, halfWidthCm, edgeColor);
    addStrip(edges, piece, 1, edgeHalfRatio, halfWidthCm, edgeColor);
    addSlopeStripes(stripes, piece, halfWidthCm);
    if (index === 0) addStartLine(startLine, piece, halfWidthCm);
  });

  return {
    road: road.build(),
    selected: selected.empty ? null : selected.build(),
    walls: walls.build(),
    laneLines: laneLines.build(),
    edges: edges.build(),
    stripes: stripes.build(),
    startLine: startLine.build(),
  };
}
