import type { KLPoint, KLVisualScene } from "@/jiangmen/types";
import { colorChannels } from "./geometry";
import { clamp } from "@/lib/math";

/** 江门内部单位 → three.js 世界单位（米） */
export const VISUAL_UNIT_SCALE = 0.01;
/** Float32Array stores finite doubles outside this range as Infinity. */
const MAX_FLOAT32 = 3.4028234663852886e38;

/** three.js 顶点色缓冲：位置与颜色均为每顶点 3 个分量 */
export interface VisualMeshBuffer {
  key: string;
  positions: Float32Array;
  colors: Float32Array;
  indices: Uint32Array;
  transparent?: boolean;
  opacity?: number;
  depthWrite?: boolean;
  /** 与 Canvas paintLayer 同序：数字越大越后画，用 polygonOffset 避免共面闪烁 */
  renderOrder?: number;
  polygonOffsetFactor?: number;
  polygonOffsetUnits?: number;
}

export interface VisualBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

export interface VisualGeometry {
  meshes: VisualMeshBuffer[];
  bounds: VisualBounds;
}

export interface VisualMeshMaterialProps {
  transparent: boolean;
  opacity: number;
  depthWrite: boolean;
  polygonOffset: boolean;
  polygonOffsetFactor: number;
  polygonOffsetUnits: number;
}

type Vec3 = [number, number, number];
type RGB = [number, number, number];

/** Normalise a visual mesh's material flags for both Canvas and three.js renderers. */
export function visualMeshMaterialProps(buffer: VisualMeshBuffer): VisualMeshMaterialProps {
  // 材质配置可能来自损坏的缓存/调试数据；读取字段本身抛错时按缺省材质处理，
  // 不能中断 three.js 与 Canvas 两条渲染路径。
  const readProperty = (key: keyof VisualMeshBuffer): unknown => {
    try {
      return buffer[key];
    } catch {
      return undefined;
    }
  };
  const rawOpacity = readProperty("opacity");
  const opacity = typeof rawOpacity === "number" && Number.isFinite(rawOpacity)
    ? Math.max(0, Math.min(1, rawOpacity))
    : 1;
  const rawOffsetFactor = readProperty("polygonOffsetFactor");
  const polygonOffsetFactor = typeof rawOffsetFactor === "number" && Number.isFinite(rawOffsetFactor)
    ? rawOffsetFactor
    : 0;
  const rawOffsetUnits = readProperty("polygonOffsetUnits");
  const polygonOffsetUnits = typeof rawOffsetUnits === "number" && Number.isFinite(rawOffsetUnits)
    ? rawOffsetUnits
    : 0;
  return {
    transparent: readProperty("transparent") === true,
    opacity,
    depthWrite: readProperty("depthWrite") !== false,
    polygonOffset: polygonOffsetFactor !== 0 || polygonOffsetUnits !== 0,
    polygonOffsetFactor,
    polygonOffsetUnits,
  };
}

function finiteCoordinate(value: unknown): number {
  if (typeof value === "number") return value;
  if (typeof value !== "string" && typeof value !== "boolean") return Number.NaN;
  try {
    return Number(value);
  } catch {
    return Number.NaN;
  }
}

function safeProperty(entity: object, property: string): unknown {
  try {
    return (entity as Record<string, unknown>)[property];
  } catch {
    return undefined;
  }
}

function safeColorValue(entity: object): unknown {
  return safeProperty(entity, "color");
}

/** Scale a finite coordinate without turning an extreme finite input into Infinity. */
function scaledCoordinate(value: number): number {
  const scaled = value * VISUAL_UNIT_SCALE;
  return Number.isFinite(scaled) && Math.abs(scaled) <= MAX_FLOAT32 ? scaled : Number.NaN;
}

/** 折线细带总宽（世界单位）与抬升量，抬升用于避开与路面共面的 z-fighting */
const LINE_WIDTH = 0.015;
const LINE_LIFT = 0.002;
/** 支柱截面半宽（世界单位） */
const SUPPORT_HALF_SIZE = 0.01;
const DEFAULT_DROP_OPACITY = 0.55;
/** 限制层级推导出的绘制顺序与多边形偏移，避免极大有限值溢出。 */
const MAX_LAYER_STEP = 1e6;

/**
 * Canvas 的 paintLayer 只能区分层级；同层内仍靠画家算法决定遮挡。
 * three.js 的深度测试对共面面片不区分先后，这里按面类型给同层面一个稳定顺序，
 * 避免底面/底座在白色路面上闪出斑块。数字越大越后画。
 */
const FACE_TYPE_ORDER: Record<string, number> = {
  underside: 0,
  base: 1,
  "seam-underside-cover": 1,
  "seam-base-cover": 2,
  "end-cap": 2,
  wall: 3,
  "seam-wall-cover": 4,
  road: 5,
  "road-paint": 6,
  "seam-cover": 7,
};

function faceTypeOrder(type: string): number {
  return Object.prototype.hasOwnProperty.call(FACE_TYPE_ORDER, type) ? FACE_TYPE_ORDER[type]! : 3;
}

/** 面类型可能来自损坏的导入数据；toString/valueOf 抛错时按未知类型回退。 */
function safeFaceType(value: unknown): string {
  if (typeof value === "string") return value;
  try {
    return String(value ?? "road");
  } catch {
    return "road";
  }
}

function toWorld(point: KLPoint | undefined): Vec3 | null {
  if (!point) return null;
  const x = finiteCoordinate(safeProperty(point, "x"));
  const y = finiteCoordinate(safeProperty(point, "y"));
  const rawZ = safeProperty(point, "z");
  const z = rawZ == null ? 0 : finiteCoordinate(rawZ);
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return null;
  const worldX = scaledCoordinate(x);
  const worldY = scaledCoordinate(z);
  const worldZ = scaledCoordinate(y);
  if (!Number.isFinite(worldX) || !Number.isFinite(worldY) || !Number.isFinite(worldZ)) return null;
  return [worldX, worldY, worldZ];
}

function writeWorld(point: KLPoint | undefined, out: Vec3): boolean {
  if (!point) return false;
  const x = finiteCoordinate(safeProperty(point, "x"));
  const y = finiteCoordinate(safeProperty(point, "y"));
  const rawZ = safeProperty(point, "z");
  const z = rawZ == null ? 0 : finiteCoordinate(rawZ);
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return false;
  const worldX = scaledCoordinate(x);
  const worldY = scaledCoordinate(z);
  const worldZ = scaledCoordinate(y);
  if (!Number.isFinite(worldX) || !Number.isFinite(worldY) || !Number.isFinite(worldZ)) return false;
  out[0] = worldX;
  out[1] = worldY;
  out[2] = worldZ;
  return true;
}

function expandHex(color: string): string | null {
  const text = color.trim().replace(/^#/, "");
  if (/^[0-9a-f]{3}$/i.test(text)) {
    return `#${text[0]}${text[0]}${text[1]}${text[1]}${text[2]}${text[2]}`;
  }
  if (/^[0-9a-f]{4}$/i.test(text)) {
    return `#${text[0]}${text[0]}${text[1]}${text[1]}${text[2]}${text[2]}`;
  }
  if (/^[0-9a-f]{6}$/i.test(text)) return `#${text}`;
  if (/^[0-9a-f]{8}$/i.test(text)) return `#${text.slice(0, 6)}`;
  return null;
}

/** 与 geometry.ts 的 colorChannels 共用 sRGB → 线性换算，支持 #rgb/#rrggbb/#rrggbbaa 与 rgb()/rgba() */
function parseColor(raw: string | undefined, fallback: string): { rgb: RGB; alpha: number } {
  const rawKey = raw ?? "";
  let byFallback = colorCache.get(rawKey);
  if (!byFallback) {
    if (colorCache.size >= COLOR_CACHE_LIMIT) colorCache.delete(colorCache.keys().next().value!);
    colorCache.set(rawKey, (byFallback = new Map()));
  }
  const cached = byFallback.get(fallback);
  if (cached) return cached;
  const parsed = parseColorUncached(raw, fallback);
  if (byFallback.size < 2048) byFallback.set(fallback, parsed);
  return parsed;
}

const COLOR_CACHE_LIMIT = 2048;
const colorCache = new Map<string, Map<string, { rgb: RGB; alpha: number }>>();

function parseColorUncached(raw: string | undefined, fallback: string): { rgb: RGB; alpha: number } {
  const trimmed = typeof raw === "string" ? raw.trim() : "";
  const source = trimmed || fallback;
  const functional = /^rgba?\(([^)]*)\)$/i.exec(source);
  if (functional) {
    const parts = functional[1]!.split(/[\s,/]+/).filter(Boolean);
    if (parts.length >= 3) {
      const byte = (part: string) => {
        const value = part.endsWith("%") ? (parseFloat(part) / 100) * 255 : Number(part);
        return Number.isFinite(value) ? clamp(Math.round(value), 0, 255) : 0;
      };
      const hexByte = (value: number) => value.toString(16).padStart(2, "0");
      const hex = `#${hexByte(byte(parts[0]!))}${hexByte(byte(parts[1]!))}${hexByte(byte(parts[2]!))}`;
      const alphaRaw = parts[3];
      const alpha = alphaRaw == null
        ? 1
        : alphaRaw.endsWith("%")
          ? parseFloat(alphaRaw) / 100
          : Number(alphaRaw);
      return { rgb: colorChannels(hex) as RGB, alpha: Number.isFinite(alpha) ? clamp(alpha, 0, 1) : 1 };
    }
  }
  // 8 位 #rrggbbaa 的 alpha 不能被 expandHex 丢掉：与 rgba() 分支保持一致，
  // 否则断崖等透明面若改用 hex 写法会变成不透明。
  const trimmedSource = source.trim();
  const trimmedFallback = fallback.trim();
  const hex8 = /^#?[0-9a-f]{8}$/i.test(trimmedSource) ? trimmedSource : /^#?[0-9a-f]{8}$/i.test(trimmedFallback) ? trimmedFallback : null;
  const hex4 = !hex8 && (/^#?[0-9a-f]{4}$/i.test(trimmedSource) ? trimmedSource : /^#?[0-9a-f]{4}$/i.test(trimmedFallback) ? trimmedFallback : null);
  const hex = expandHex(source) ?? expandHex(fallback) ?? "#ffffff";
  const alphaNibble = hex4 ? parseInt(hex4.replace(/^#/, "").slice(3, 4), 16) : 0;
  const alpha = hex8
    ? clamp(parseInt(hex8.replace(/^#/, "").slice(6, 8), 16) / 255, 0, 1)
    : hex4
      ? clamp(((alphaNibble << 4) | alphaNibble) / 255, 0, 1)
      : 1;
  return { rgb: colorChannels(hex) as RGB, alpha };
}

/** 折线相邻两点之间生成一条水平细带，端点高度沿用各自原始高度 */
const ribbonStrip: Vec3[] = [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]];
const highlightKeyBuffer: string[] = [];
const lineFromScratch: Vec3 = [0, 0, 0];
const lineToScratch: Vec3 = [0, 0, 0];
const supportFromScratch: Vec3 = [0, 0, 0];
const supportToScratch: Vec3 = [0, 0, 0];
const writeVec3 = (out: Vec3, x: number, y: number, z: number): void => {
  out[0] = x;
  out[1] = y;
  out[2] = z;
};
function ribbon(a: Vec3, b: Vec3): Vec3[] | null {
  const dx = b[0] - a[0];
  const dz = b[2] - a[2];
  const length = Math.hypot(dx, dz);
  if (!Number.isFinite(length) || length < 1e-9) return null;
  const nx = (-dz / length) * (LINE_WIDTH / 2);
  const nz = (dx / length) * (LINE_WIDTH / 2);
  const ay = a[1] + LINE_LIFT;
  const by = b[1] + LINE_LIFT;
  writeVec3(ribbonStrip[0]!, a[0] + nx, ay, a[2] + nz);
  writeVec3(ribbonStrip[1]!, a[0] - nx, ay, a[2] - nz);
  writeVec3(ribbonStrip[2]!, b[0] - nx, by, b[2] - nz);
  writeVec3(ribbonStrip[3]!, b[0] + nx, by, b[2] + nz);
  return ribbonStrip;
}

class VisualMeshBuilder {
  readonly bounds: VisualBounds = {
    minX: Infinity,
    maxX: -Infinity,
    minY: Infinity,
    maxY: -Infinity,
    minZ: Infinity,
    maxZ: -Infinity,
  };
  transparent?: boolean;
  opacity?: number;
  depthWrite?: boolean;
  renderOrder?: number;
  polygonOffsetFactor?: number;
  polygonOffsetUnits?: number;

  private positions: number[] = [];
  private colors: number[] = [];
  private indices: number[] = [];

  constructor(readonly key: string, options: Partial<Omit<VisualMeshBuffer, "positions" | "colors" | "indices" | "key">> = {}) {
    this.transparent = options.transparent;
    this.opacity = options.opacity;
    this.depthWrite = options.depthWrite;
    this.renderOrder = options.renderOrder;
    this.polygonOffsetFactor = options.polygonOffsetFactor;
    this.polygonOffsetUnits = options.polygonOffsetUnits;
  }

  get empty(): boolean {
    return this.indices.length === 0;
  }

  /** 直接写入一个顶点并更新包围盒，供 addSupport 等固定形状场景省去中间数组。 */
  pushVertex(point: Vec3, rgb: RGB): void {
    this.positions.push(point[0], point[1], point[2]);
    this.colors.push(rgb[0], rgb[1], rgb[2]);
    this.bounds.minX = Math.min(this.bounds.minX, point[0]);
    this.bounds.maxX = Math.max(this.bounds.maxX, point[0]);
    this.bounds.minY = Math.min(this.bounds.minY, point[1]);
    this.bounds.maxY = Math.max(this.bounds.maxY, point[1]);
    this.bounds.minZ = Math.min(this.bounds.minZ, point[2]);
    this.bounds.maxZ = Math.max(this.bounds.maxZ, point[2]);
  }

  /** 写入共享四顶点的四边形（扇形三角化），与 addPolygon 的四点情形完全一致但省去临时数组。 */
  addQuad(a: Vec3, b: Vec3, c: Vec3, d: Vec3, rgb: RGB): void {
    const base = this.positions.length / 3;
    this.positions.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2], d[0], d[1], d[2]);
    const color0 = rgb[0];
    const color1 = rgb[1];
    const color2 = rgb[2];
    this.colors.push(color0, color1, color2, color0, color1, color2, color0, color1, color2, color0, color1, color2);
    const bounds = this.bounds;
    if (a[0] < bounds.minX) bounds.minX = a[0];
    if (a[0] > bounds.maxX) bounds.maxX = a[0];
    if (a[1] < bounds.minY) bounds.minY = a[1];
    if (a[1] > bounds.maxY) bounds.maxY = a[1];
    if (a[2] < bounds.minZ) bounds.minZ = a[2];
    if (a[2] > bounds.maxZ) bounds.maxZ = a[2];
    if (b[0] < bounds.minX) bounds.minX = b[0];
    if (b[0] > bounds.maxX) bounds.maxX = b[0];
    if (b[1] < bounds.minY) bounds.minY = b[1];
    if (b[1] > bounds.maxY) bounds.maxY = b[1];
    if (b[2] < bounds.minZ) bounds.minZ = b[2];
    if (b[2] > bounds.maxZ) bounds.maxZ = b[2];
    if (c[0] < bounds.minX) bounds.minX = c[0];
    if (c[0] > bounds.maxX) bounds.maxX = c[0];
    if (c[1] < bounds.minY) bounds.minY = c[1];
    if (c[1] > bounds.maxY) bounds.maxY = c[1];
    if (c[2] < bounds.minZ) bounds.minZ = c[2];
    if (c[2] > bounds.maxZ) bounds.maxZ = c[2];
    if (d[0] < bounds.minX) bounds.minX = d[0];
    if (d[0] > bounds.maxX) bounds.maxX = d[0];
    if (d[1] < bounds.minY) bounds.minY = d[1];
    if (d[1] > bounds.maxY) bounds.maxY = d[1];
    if (d[2] < bounds.minZ) bounds.minZ = d[2];
    if (d[2] > bounds.maxZ) bounds.maxZ = d[2];
    this.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }

  /** 扇形三角化任意多边形；少于 3 点直接跳过 */
  addPolygon(points: readonly Vec3[], rgb: RGB): void {
    if (points.length < 3) return;
    const base = this.positions.length / 3;
    let minX = this.bounds.minX;
    let maxX = this.bounds.maxX;
    let minY = this.bounds.minY;
    let maxY = this.bounds.maxY;
    let minZ = this.bounds.minZ;
    let maxZ = this.bounds.maxZ;
    const positions = this.positions;
    const colors = this.colors;
    const color0 = rgb[0];
    const color1 = rgb[1];
    const color2 = rgb[2];
    for (let index = 0; index < points.length; index++) {
      const point = points[index]!;
      const px = point[0];
      const py = point[1];
      const pz = point[2];
      positions.push(px, py, pz);
      colors.push(color0, color1, color2);
      if (px < minX) minX = px;
      if (px > maxX) maxX = px;
      if (py < minY) minY = py;
      if (py > maxY) maxY = py;
      if (pz < minZ) minZ = pz;
      if (pz > maxZ) maxZ = pz;
    }
    this.bounds.minX = minX;
    this.bounds.maxX = maxX;
    this.bounds.minY = minY;
    this.bounds.maxY = maxY;
    this.bounds.minZ = minZ;
    this.bounds.maxZ = maxZ;
    for (let index = 1; index < points.length - 1; index++) {
      this.indices.push(base, base + index, base + index + 1);
    }
  }

  /** 直接把江门原始点转换后写入缓冲，省去每个面一份 Vec3 中间数组。 */
  addKlPolygon(points: readonly KLPoint[], rgb: RGB): void {
    if (points.length < 3) return;
    const base = this.positions.length / 3;
    let written = 0;
    let minX = this.bounds.minX;
    let maxX = this.bounds.maxX;
    let minY = this.bounds.minY;
    let maxY = this.bounds.maxY;
    let minZ = this.bounds.minZ;
    let maxZ = this.bounds.maxZ;
    const positions = this.positions;
    const colors = this.colors;
    const color0 = rgb[0];
    const color1 = rgb[1];
    const color2 = rgb[2];
    for (let index = 0; index < points.length; index++) {
      const point = points[index]!;
      // 面的点可能来自导入/损坏数据，缺失的点对象会让整个场景构建抛错；
      // 与紧随其后的有限坐标守卫一致，跳过该点而不中断其它几何。
      if (!point) continue;
      const x = finiteCoordinate(safeProperty(point, "x"));
      const y = finiteCoordinate(safeProperty(point, "y"));
      const rawZ = safeProperty(point, "z");
      const z = rawZ == null ? 0 : finiteCoordinate(rawZ);
      if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) continue;
      const wx = scaledCoordinate(x);
      const wy = scaledCoordinate(z);
      const wz = scaledCoordinate(y);
      if (!Number.isFinite(wx) || !Number.isFinite(wy) || !Number.isFinite(wz)) continue;
      positions.push(wx, wy, wz);
      colors.push(color0, color1, color2);
      if (wx < minX) minX = wx;
      if (wx > maxX) maxX = wx;
      if (wy < minY) minY = wy;
      if (wy > maxY) maxY = wy;
      if (wz < minZ) minZ = wz;
      if (wz > maxZ) maxZ = wz;
      written++;
    }
    if (written < 3) {
      // 少于三个有效顶点不会生成三角面；回滚写入，避免空面污染包围盒。
      positions.length = base * 3;
      colors.length = base * 3;
      return;
    }
    this.bounds.minX = minX;
    this.bounds.maxX = maxX;
    this.bounds.minY = minY;
    this.bounds.maxY = maxY;
    this.bounds.minZ = minZ;
    this.bounds.maxZ = maxZ;
    for (let index = 1; index < written - 1; index++) {
      this.indices.push(base, base + index, base + index + 1);
    }
  }

  build(): VisualMeshBuffer | null {
    if (this.empty) return null;
    return {
      key: this.key,
      positions: new Float32Array(this.positions),
      colors: new Float32Array(this.colors),
      indices: new Uint32Array(this.indices),
      transparent: this.transparent,
      opacity: this.opacity,
      depthWrite: this.depthWrite,
      renderOrder: this.renderOrder,
      polygonOffsetFactor: this.polygonOffsetFactor,
      polygonOffsetUnits: this.polygonOffsetUnits,
    };
  }
}

function mergeBounds(target: VisualBounds, source: VisualBounds): void {
  const { minX, maxX, minY, maxY, minZ, maxZ } = source;
  if (!Number.isFinite(minX)) return;
  target.minX = Math.min(target.minX, minX);
  target.maxX = Math.max(target.maxX, maxX);
  target.minY = Math.min(target.minY, minY);
  target.maxY = Math.max(target.maxY, maxY);
  target.minZ = Math.min(target.minZ, minZ);
  target.maxZ = Math.max(target.maxZ, maxZ);
}

const supportAxisScratch: Vec3 = [0, 0, 0];
const supportUnitScratch: Vec3 = [0, 0, 0];
const supportNormalScratch: Vec3 = [0, 0, 0];
const supportBinormalScratch: Vec3 = [0, 0, 0];
const supportReferenceScratch: Vec3 = [0, 0, 0];
const supportBottomScratch: Vec3[] = [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]];
const supportTopScratch: Vec3[] = [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]];
const supportSigns = [[1, 1], [1, -1], [-1, -1], [-1, 1]] as const;
const writeCrossInto = (out: Vec3, a: Vec3, b: Vec3): Vec3 => {
  writeVec3(
    out,
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  );
  return out;
};
const normalizeInto = (out: Vec3, vector: Vec3): Vec3 | null => {
  const length = Math.hypot(vector[0], vector[1], vector[2]);
  if (!Number.isFinite(length) || length < 1e-9) return null;
  writeVec3(out, vector[0] / length, vector[1] / length, vector[2] / length);
  return out;
};

/** 沿 from → to 生成细长方体支柱，包含一个正交基与六个外侧四边形 */
function addSupport(builder: VisualMeshBuilder, from: Vec3, to: Vec3, rgb: RGB): void {
  const axis = supportAxisScratch;
  writeVec3(axis, to[0] - from[0], to[1] - from[1], to[2] - from[2]);
  const length = Math.hypot(axis[0], axis[1], axis[2]);
  if (!Number.isFinite(length) || length < 1e-9) return;
  const unit = supportUnitScratch;
  writeVec3(unit, axis[0] / length, axis[1] / length, axis[2] / length);
  const reference = supportReferenceScratch;
  if (Math.abs(unit[1]) > 0.95) writeVec3(reference, 1, 0, 0);
  else writeVec3(reference, 0, 1, 0);
  const n = normalizeInto(supportNormalScratch, writeCrossInto(axis, unit, reference));
  if (!n) return;
  const m = normalizeInto(supportBinormalScratch, writeCrossInto(axis, n, unit));
  if (!m) return;

  const bottom = supportBottomScratch;
  const top = supportTopScratch;
  for (let index = 0; index < supportSigns.length; index++) {
    const [sn, sm] = supportSigns[index]!;
    const offsetX = (n[0] * sn + m[0] * sm) * SUPPORT_HALF_SIZE;
    const offsetY = (n[1] * sn + m[1] * sm) * SUPPORT_HALF_SIZE;
    const offsetZ = (n[2] * sn + m[2] * sm) * SUPPORT_HALF_SIZE;
    writeVec3(bottom[index]!, from[0] + offsetX, from[1] + offsetY, from[2] + offsetZ);
    writeVec3(top[index]!, to[0] + offsetX, to[1] + offsetY, to[2] + offsetZ);
  }
  for (let index = 0; index < 4; index++) {
    const next = (index + 1) % 4;
    builder.addQuad(bottom[index]!, bottom[next]!, top[next]!, top[index]!, rgb);
  }
  builder.addQuad(top[0]!, top[1]!, top[2]!, top[3]!, rgb);
  builder.addQuad(bottom[3]!, bottom[2]!, bottom[1]!, bottom[0]!, rgb);
}

/**
 * 把 Canvas 的 KLVisualScene 转成 three.js 可直接消费的顶点色几何。
 *
 * 坐标映射与现有 3D 视图一致：江门 (x, y) 是水平面、z 是高度，
 * three.js 用 y 轴向上，因此 (x, z, y) × VISUAL_UNIT_SCALE，与 Canvas 投影保持同向。
 */
export function buildVisualGeometry(scene: KLVisualScene): VisualGeometry {
  // 场景可能来自损坏的缓存/props；非对象容器不能作为 WeakMap 键，
  // 也读不到 ground/faces。返回稳定的空几何，避免三个渲染入口同时中断。
  if (!scene || typeof scene !== "object" || Array.isArray(scene)) return EMPTY_GEOMETRY;
  const cached = geometryCache.get(scene);
  if (cached) return cached;
  const ground = new VisualMeshBuilder("ground", { renderOrder: -1 });
  const faceBuilders = new Map<number, Map<string, VisualMeshBuilder>>();
  const faceBuilderFor = (layer: number, type: string): VisualMeshBuilder => {
    let byType = faceBuilders.get(layer);
    if (!byType) faceBuilders.set(layer, (byType = new Map()));
    let builder = byType.get(type);
    if (!builder) {
      const safeLayer = Number.isFinite(layer) ? Math.max(-MAX_LAYER_STEP, Math.min(MAX_LAYER_STEP, layer)) : 0;
      const order = safeLayer * 10 + faceTypeOrder(type);
      builder = new VisualMeshBuilder(layer === 0 && type === "road" ? "faces" : `faces-${layer}-${type}`, {
        renderOrder: order,
        polygonOffsetFactor: -order,
        polygonOffsetUnits: -order,
      });
      byType.set(type, builder);
    }
    return builder;
  };
  // 每个 alpha 单独一个网格：透明度属于材质而非顶点色，把不同 alpha 的
  // drop-face 塞进同一个网格会让最后一个面的透明度覆盖所有面。第一个
  // alpha 仍用 "drop-face" 键，保持单一断崖场景的网格键不变。
  const dropFaceBuilders = new Map<string, VisualMeshBuilder>();
  const dropFaceBuilderFor = (alpha: number): VisualMeshBuilder => {
    const safeAlpha = Number.isFinite(alpha) ? alpha : DEFAULT_DROP_OPACITY;
    const alphaKey = safeAlpha.toFixed(6);
    let builder = dropFaceBuilders.get(alphaKey);
    if (!builder) {
      const isFirst = dropFaceBuilders.size === 0;
      builder = new VisualMeshBuilder(isFirst ? "drop-face" : `drop-face-${alphaKey}`, {
        transparent: true,
        opacity: safeAlpha,
        depthWrite: false,
        renderOrder: 20,
      });
      dropFaceBuilders.set(alphaKey, builder);
    }
    return builder;
  };
  const railBuilders = new Map<number, VisualMeshBuilder>();
  const railBuilderFor = (layer: number): VisualMeshBuilder => {
    let builder = railBuilders.get(layer);
    if (!builder) {
      const safeLayer = Number.isFinite(layer) ? Math.max(-MAX_LAYER_STEP, Math.min(MAX_LAYER_STEP, layer)) : 0;
      const order = safeLayer * 10 + 8;
      builder = new VisualMeshBuilder(railBuilders.size === 0 ? "rail" : `rail-${layer}`, {
        renderOrder: order,
        polygonOffsetFactor: -order,
        polygonOffsetUnits: -order,
      });
      railBuilders.set(layer, builder);
    }
    return builder;
  };
  const supports = new VisualMeshBuilder("supports", { renderOrder: 1 });

  const groundPoints: Vec3[] = [];
  // ground/supports 可能来自导入或调试场景；非数组容器不能参与索引遍历，
  // 否则读取下标会触发 Proxy getter 抛错，中断整个三维预览构建。
  const groundSource = Array.isArray(scene.ground) ? scene.ground : [];
  for (let pointIndex = 0; pointIndex < groundSource.length; pointIndex++) {
    const point = groundSource[pointIndex]!;
    if (!point || typeof point !== "object") continue;
    const world = toWorld(point);
    if (world) groundPoints.push(world);
  }
  ground.addPolygon(groundPoints, parseColor("#263440", "#263440").rgb);

  const sceneFaces = Array.isArray(scene.faces) ? scene.faces : [];
  for (let faceIndex = 0; faceIndex < sceneFaces.length; faceIndex++) {
    const face = sceneFaces[faceIndex]!;
    if (!face || typeof face !== "object") continue;
    const points = safeProperty(face, "points");
    if (!Array.isArray(points) || points.length < 3) continue;
    const { rgb, alpha } = parseColor(safeColorValue(face) as string | undefined, "#d7d9d7");
    const faceType = safeProperty(face, "type");
    if (faceType === "drop-face") {
      dropFaceBuilderFor(alpha).addKlPolygon(points, rgb);
    } else {
      const paintLayer = Number(safeProperty(face, "paintLayer"));
      const safePaintLayer = Number.isFinite(paintLayer)
        ? Math.max(-MAX_LAYER_STEP, Math.min(MAX_LAYER_STEP, paintLayer))
        : 0;
      faceBuilderFor(safePaintLayer, safeFaceType(faceType)).addKlPolygon(points, rgb);
    }
  }

  const sceneLines = Array.isArray(scene.lines) ? scene.lines : [];
  for (let lineIndex = 0; lineIndex < sceneLines.length; lineIndex++) {
    const line = sceneLines[lineIndex]!;
    if (!line || typeof line !== "object") continue;
    const { rgb } = parseColor(safeColorValue(line) as string | undefined, "#ffffff");
    const rawLayer = Number(safeProperty(line, "paintLayer"));
    const railBuilder = railBuilderFor(Number.isFinite(rawLayer)
      ? Math.max(-MAX_LAYER_STEP, Math.min(MAX_LAYER_STEP, rawLayer))
      : 0);
    const rawPoints = safeProperty(line, "points");
    const points = Array.isArray(rawPoints) ? rawPoints : [];
    const from = lineFromScratch;
    const to = lineToScratch;
    for (let index = 1; index < points.length; index++) {
      if (!writeWorld(points[index - 1], from) || !writeWorld(points[index], to)) continue;
      const ribbonPoints = ribbon(from, to);
      if (ribbonPoints) railBuilder.addPolygon(ribbonPoints, rgb);
    }
  }

  const supportColor = parseColor("#9eabb0", "#9eabb0").rgb;
  const sceneSupports = Array.isArray(scene.supports) ? scene.supports : [];
  for (let supportIndex = 0; supportIndex < sceneSupports.length; supportIndex++) {
    const support = sceneSupports[supportIndex]!;
    if (!support || typeof support !== "object") continue;
    if (writeWorld(safeProperty(support, "from") as KLPoint | undefined, supportFromScratch) &&
        writeWorld(safeProperty(support, "to") as KLPoint | undefined, supportToScratch)) {
      addSupport(supports, supportFromScratch, supportToScratch, supportColor);
    }
  }

  const builders: VisualMeshBuilder[] = [ground];
  for (const byType of faceBuilders.values()) for (const builder of byType.values()) builders.push(builder);
  for (const dropBuilder of dropFaceBuilders.values()) builders.push(dropBuilder);
  for (const railBuilder of railBuilders.values()) builders.push(railBuilder);
  builders.push(supports);
  const meshes: VisualMeshBuffer[] = [];
  for (let builderIndex = 0; builderIndex < builders.length; builderIndex++) {
    const builder = builders[builderIndex]!;
    const mesh = builder.build();
    if (mesh) meshes.push(mesh);
  }
  const bounds: VisualBounds = {
    minX: Infinity,
    maxX: -Infinity,
    minY: Infinity,
    maxY: -Infinity,
    minZ: Infinity,
    maxZ: -Infinity,
  };
  for (let builderIndex = 0; builderIndex < builders.length; builderIndex++) {
    mergeBounds(bounds, builders[builderIndex]!.bounds);
  }
  if (!Number.isFinite(bounds.minX)) {
    Object.assign(bounds, { minX: 0, maxX: 0, minY: 0, maxY: 0, minZ: 0, maxZ: 0 });
  }
  const result = { meshes, bounds };
  geometryCache.set(scene, result);
  return result;
}

/** 畸形场景的共享空几何：无网格、零包围盒，渲染入口可直接消费。 */
const EMPTY_GEOMETRY: VisualGeometry = {
  meshes: [],
  bounds: { minX: 0, maxX: 0, minY: 0, maxY: 0, minZ: 0, maxZ: 0 },
};

/** 场景对象不可变；缩略图尺寸变化与多视图共用时无需重复构建三角网格。 */
const geometryCache = new WeakMap<KLVisualScene, VisualGeometry>();

/** 编辑器选中模块的高亮色，沿用旧 3D 视图的蓝色 */
const HIGHLIGHT_COLOR = "#38bdf8";
const HIGHLIGHT_OPACITY = 0.6;
/** 高于普通面、护栏与落差面，确保选区可见 */
const HIGHLIGHT_RENDER_ORDER = 30;

function safeUid(entity: object, property: "moduleId" | "fromModuleId"): unknown {
  return safeProperty(entity, property);
}

function matchesUid(entity: { moduleId?: string }, selected: ReadonlySet<string>): boolean {
  // 空字符串是合法的 piece uid，不能用真值判断跳过。
  const uid = safeUid(entity, "moduleId");
  if (typeof uid === "string" && selected.has(uid)) return true;
  const from = safeUid(entity, "fromModuleId");
  return typeof from === "string" && selected.has(from);
}

/**
 * 按编辑器选中的 piece.uid 从同源场景挑出面与线，生成可叠加的半透明高亮网格。
 * 不改动 buildVisualGeometry 的基础网格；接缝盖片通过 fromModuleId 一起高亮。
 */
export function buildVisualHighlight(scene: KLVisualScene, uids: readonly string[]): VisualMeshBuffer | null {
  // 场景可能来自损坏的缓存/props；非对象容器不能作为 WeakMap 键，
  // 也读不到 faces/lines。与 buildVisualGeometry 一致返回无高亮。
  if (!scene || typeof scene !== "object" || Array.isArray(scene)) return null;
  // 选中列表可能来自损坏的 props；非数组容器不能参与索引遍历，
  // 否则读取下标会触发 Proxy getter 抛错，中断三维预览的高亮构建。
  const sourceUids: readonly unknown[] = Array.isArray(uids) ? uids : [];
  if (sourceUids.length === 0) return null;
  const selected = new Set<string>();
  for (let uidIndex = 0; uidIndex < sourceUids.length; uidIndex++) {
    const uid = sourceUids[uidIndex];
    if (typeof uid === "string") selected.add(uid);
  }
  if (selected.size === 0) return null;
  highlightKeyBuffer.length = 0;
  for (const uid of selected) highlightKeyBuffer.push(uid);
  highlightKeyBuffer.sort();
  let cacheKey = "";
  for (let index = 0; index < highlightKeyBuffer.length; index++) {
    if (index) cacheKey += "\u0000";
    const uid = highlightKeyBuffer[index]!;
    cacheKey += `${uid.length}:${uid}`;
  }
  const cachedEntry = highlightCache.get(scene);
  const cached = cachedEntry?.get(cacheKey);
  if (cached !== undefined) return cached;

  const builder = new VisualMeshBuilder("selection-highlight", {
    transparent: true,
    opacity: HIGHLIGHT_OPACITY,
    depthWrite: false,
    renderOrder: HIGHLIGHT_RENDER_ORDER,
    polygonOffsetFactor: -HIGHLIGHT_RENDER_ORDER,
    polygonOffsetUnits: -HIGHLIGHT_RENDER_ORDER,
  });
  const rgb = parseColor(HIGHLIGHT_COLOR, HIGHLIGHT_COLOR).rgb;

  const highlightFaces = Array.isArray(scene.faces) ? scene.faces : [];
  for (let faceIndex = 0; faceIndex < highlightFaces.length; faceIndex++) {
    const face = highlightFaces[faceIndex]!;
    if (!face || typeof face !== "object") continue;
    if (!matchesUid(face, selected)) continue;
    const rawPoints = safeProperty(face, "points");
    builder.addKlPolygon(Array.isArray(rawPoints) ? rawPoints : [], rgb);
  }

  const highlightLines = Array.isArray(scene.lines) ? scene.lines : [];
  for (let lineIndex = 0; lineIndex < highlightLines.length; lineIndex++) {
    const line = highlightLines[lineIndex]!;
    if (!line || typeof line !== "object") continue;
    if (!matchesUid(line, selected)) continue;
    const rawPoints = safeProperty(line, "points");
    const points = Array.isArray(rawPoints) ? rawPoints : [];
    const from = lineFromScratch;
    const to = lineToScratch;
    for (let index = 1; index < points.length; index++) {
      if (!writeWorld(points[index - 1], from) || !writeWorld(points[index], to)) continue;
      const ribbonPoints = ribbon(from, to);
      if (ribbonPoints) builder.addPolygon(ribbonPoints, rgb);
    }
  }

  const result = builder.build();
  let entry = highlightCache.get(scene);
  if (!entry) {
    entry = new Map();
    highlightCache.set(scene, entry);
  }
  if (entry.size >= 8) {
    const oldest = entry.keys().next().value;
    if (oldest !== undefined) entry.delete(oldest);
  }
  entry.set(cacheKey, result);
  return result;
}

const highlightCache = new WeakMap<KLVisualScene, Map<string, VisualMeshBuffer | null>>();
