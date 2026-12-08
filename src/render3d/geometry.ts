import type { PieceLayout, TrackLayout } from "@/core/geom";
import { heightColor } from "@/render2d/height-color";
import { TONE_FILL } from "@/render2d/draw";

/**
 * 3D 几何构建：把几何内核的采样点转换成 three.js 可直接使用的三角网格。
 *
 * 坐标换算：世界平面 x/y 单位厘米、高度 z 单位毫米；three.js 的 y 轴向上，
 * 1 单位 = 1 米。因此 (x, y, z) → (x/100, z/1000, -y/100)，俯视时与 2D 画布同向。
 *
 * 横坡 roll 在采样点里只是角度，左右边缘的 z 相同；这里按左右偏移把边缘抬高/压低，
 * 让弯道倾斜可见。路面做成有厚度的板，立体交叉时能看出高差。
 */

/** 路面厚度（米） */
export const ROAD_THICKNESS = 0.012;

/** 车道线与护边相对路面的抬升（米），避免共面闪烁 */
const LINE_LIFT = 0.0012;

/** 车道分隔线半宽（米） */
const LANE_LINE_HALF_WIDTH = 0.004;

/** 护边半宽（米） */
const EDGE_HALF_WIDTH = 0.015;

export type MeshColorMode = "family" | "height";

/** 一组三角网格的位置、颜色和索引 */
export interface MeshBuffers {
  positions: Float32Array;
  colors: Float32Array;
  indices: Uint32Array;
}

export interface TrackMesh {
  /** 路面与侧壁（不透明） */
  road: MeshBuffers;
  /** 选中的模块路面（单独高亮） */
  selected: MeshBuffers | null;
  /** 车道分隔线 */
  laneLines: MeshBuffers;
  /** 路面两侧的护边 */
  edges: MeshBuffers;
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
 * ratio：0 = 右边缘，1 = 左边缘；横坡按 ratio 分配到左右高度。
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
  return [x / 100, z / 1000 + lift, -y / 100];
}

function surfaceColor(piece: PieceLayout, mode: MeshColorMode, z: number): RGB {
  const hex = mode === "height" ? heightColor(z) : TONE_FILL[piece.def?.tone ?? "base"];
  return colorChannels(hex);
}

/** 道路主面 + 两侧壁：一个模块内的采样点首尾相接 */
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

    // 侧壁：沿路面边缘向下延伸，颜色稍暗
    const sideColor = surfaceColor(piece, mode, centerline[i]!.z).map((channel) => channel * 0.72) as RGB;
    const down = (p: Vec3): Vec3 => [p[0], p[1] - ROAD_THICKNESS, p[2]];
    builder.quad(a, c, down(c), down(a), sideColor);
    builder.quad(d, b, down(b), down(d), sideColor);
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
  const laneLines = new MeshBuilder();
  const edges = new MeshBuilder();
  const startLine = new MeshBuilder();
  const laneColor = colorChannels("#94a3b8");
  const edgeColor = colorChannels("#f8fafc");
  const halfWidthCm = layout.trackWidth / 2;
  const lineHalfRatio = LANE_LINE_HALF_WIDTH / (layout.trackWidth / 100);
  const edgeHalfRatio = EDGE_HALF_WIDTH / (layout.trackWidth / 100);

  layout.pieces.forEach((piece, index) => {
    if (!piece.def || piece.samples.centerline.length < 2) return;
    const isSelected = piece.piece.uid === selectedUid;
    // 选中的模块单独放到高亮网格，其他网格照常绘制（车道线、护边不消失）
    addRoad(isSelected ? selected : road, piece, mode, halfWidthCm);
    for (let lane = 1; lane < 5; lane++) {
      addStrip(laneLines, piece, lane / 5, lineHalfRatio, halfWidthCm, laneColor);
    }
    addStrip(edges, piece, 0, edgeHalfRatio, halfWidthCm, edgeColor);
    addStrip(edges, piece, 1, edgeHalfRatio, halfWidthCm, edgeColor);
    if (index === 0) addStartLine(startLine, piece, halfWidthCm);
  });

  return {
    road: road.build(),
    selected: selected.empty ? null : selected.build(),
    laneLines: laneLines.build(),
    edges: edges.build(),
    startLine: startLine.build(),
  };
}
