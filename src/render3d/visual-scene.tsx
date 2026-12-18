"use client";

import { Canvas, useThree } from "@react-three/fiber";
import { Line, OrbitControls } from "@react-three/drei";
import { useEffect, useMemo, useRef, type ElementRef, type RefObject } from "react";
import * as THREE from "three";
import type { KLPoint, KLVisualLabel, KLVisualScene } from "@/jiangmen/types";
import {
  buildVisualGeometry,
  buildVisualHighlight,
  VISUAL_UNIT_SCALE,
  visualMeshMaterialProps,
  type VisualBounds,
  type VisualMeshBuffer,
} from "./visual-geometry";
import { finiteMidpoint } from "./geometry";

/** 与江门 Canvas 3D 一致的深蓝背景 */
export const VISUAL_SCENE_BACKGROUND = "#101B2B";

/** 未指定 previewYaw 时的默认方位角（Canvas 单零件同款） */
export const DEFAULT_YAW = Math.PI / 5;
/** 俯角约 30°，与 Canvas 单零件默认取景一致 */
const PITCH = Math.PI / 6;
/** 透视相机 FOV */
const FOV = 45;
/** 世界单位 / 标签像素，沿用旧 3D 视图的固定像素比例 */
const LABEL_PIXEL_SCALE = 0.0055;
const EMPTY_LABELS: KLVisualLabel[] = [];
const UNIT_BOUNDS: VisualBounds = { minX: -0.5, maxX: 0.5, minY: -0.5, maxY: 0.5, minZ: -0.5, maxZ: 0.5 };

type Vec3 = [number, number, number];

/** 江门场景坐标 (x, y, z=高度) → three.js 世界坐标 (x, z, y)，与 Canvas 3D 投影严格同向 */
function scenePointToWorld(point: KLPoint): Vec3 {
  return [
    point.x * VISUAL_UNIT_SCALE,
    (point.z ?? 0) * VISUAL_UNIT_SCALE,
    point.y * VISUAL_UNIT_SCALE,
  ];
}

function boundsCenter(bounds: VisualBounds): Vec3 {
  return [
    finiteMidpoint(bounds.minX, bounds.maxX),
    finiteMidpoint(bounds.minY, bounds.maxY),
    finiteMidpoint(bounds.minZ, bounds.maxZ),
  ];
}

/** 取景只用有限、有序的几何边界；损坏场景退化为单位盒，避免相机得到 NaN/Infinity。 */
export function safeVisualBounds(bounds: VisualBounds): VisualBounds {
  // 边界容器可能来自损坏的导入数据；读空对象的 minX 会抛 TypeError 中断场景渲染。
  if (!bounds || typeof bounds !== "object") return UNIT_BOUNDS;
  const finite =
    Number.isFinite(bounds.minX) && Number.isFinite(bounds.maxX) &&
    Number.isFinite(bounds.minY) && Number.isFinite(bounds.maxY) &&
    Number.isFinite(bounds.minZ) && Number.isFinite(bounds.maxZ) &&
    bounds.minX <= bounds.maxX && bounds.minY <= bounds.maxY && bounds.minZ <= bounds.maxZ;
  if (!finite) return UNIT_BOUNDS;
  const span = Math.max(bounds.maxX - bounds.minX, bounds.maxY - bounds.minY, bounds.maxZ - bounds.minZ);
  if (!Number.isFinite(span)) return UNIT_BOUNDS;
  return bounds;
}

/** Largest edge span of valid visual bounds, guarded against subtraction overflow. */
export function safeBoundsSpan(bounds: VisualBounds): number {
  if (!bounds || !Number.isFinite(bounds.minX)) return 1;
  const span = Math.max(
    bounds.maxX - bounds.minX,
    bounds.maxY - bounds.minY,
    bounds.maxZ - bounds.minZ,
  );
  return Number.isFinite(span) ? Math.max(1e-3, span) : Number.MAX_VALUE;
}

/** 非有限的 previewYaw 会让 initialCamera 的 sin/cos 产生 NaN，回退到默认方位角 */
export function resolveSceneYaw(previewYaw: number | undefined): number {
  return previewYaw != null && Number.isFinite(previewYaw) ? previewYaw : DEFAULT_YAW;
}

/** 汇总当前选中模块；空字符串是合法 uid，null/undefined 才表示未选中。 */
export function collectHighlightUids(selectedUid?: string | null, selectedUids?: readonly string[]): string[] {
  const ids = new Set<string>();
  if (typeof selectedUid === "string") ids.add(selectedUid);
  // 多选容器可能来自损坏的 props；字符串会被逐字符遍历成误判 uid，非数组按空处理。
  const extraUids = Array.isArray(selectedUids) ? selectedUids : [];
  for (let uidIndex = 0; uidIndex < extraUids.length; uidIndex++) {
    const uid = extraUids[uidIndex];
    if (typeof uid === "string") ids.add(uid);
  }
  return [...ids];
}

/** 标注锚点坐标必须有限，否则会污染 Three.js 变换矩阵。 */
function hasRenderablePoint(label: KLVisualLabel): boolean {
  const point = label?.point;
  if (!point) return false;
  // 标注锚点可能来自损坏的导入/遥测数据；读取分量时抛错应跳过该标注，
  // 而不是中断整个三维预览的标注收集。
  const read = (key: "x" | "y" | "z"): number => {
    try {
      const value: unknown = point[key];
      return typeof value === "number" && Number.isFinite(value) ? value : Number.NaN;
    } catch {
      return Number.NaN;
    }
  };
  let hasZ = true;
  try {
    hasZ = point.z != null;
  } catch {
    hasZ = true;
  }
  const x = read("x");
  const y = read("y");
  const z = hasZ ? read("z") : 0;
  return Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z);
}

/** 标注文本可能来自导入/损坏场景；非字符串统一回退为可读文本。 */
export function visualLabelText(label: KLVisualLabel): string {
  let text: string;
  if (typeof label?.text === "string") {
    text = label.text;
  } else {
    try {
      text = typeof label?.text === "symbol" ? "" : String(label?.text ?? "");
    } catch {
      text = "";
    }
  }
  return text.trim() || "标注";
}

/** 标注数组可能来自导入/损坏场景；缺失时按空列表处理，避免展开 undefined。 */
export function collectSceneLabels(scene: KLVisualScene, showLabels: boolean): readonly KLVisualLabel[] {
  if (!showLabels) return EMPTY_LABELS;
  // 场景对象可能来自损坏的导入数据；空对象按无标注处理，不让渲染中断。
  if (!scene || typeof scene !== "object") return EMPTY_LABELS;
  const labels = Array.isArray(scene.labels) ? scene.labels : [];
  const difficultyLabels = Array.isArray(scene.difficultyLabels) ? scene.difficultyLabels : [];
  return [...labels, ...difficultyLabels].filter(hasRenderablePoint);
}

/** 按包围盒对角线取景：整件模型完整进入画面并留出约 20% 边距 */
export function initialCamera(bounds: VisualBounds, target: Vec3, yaw: number): Vec3 {
  // 极端有限边界相减会溢出 Infinity，再乘相机距离让位置变成 NaN/Infinity，
  // 相机与 OrbitControls 目标错乱导致画面全空。限制取景半径到安全上限，
  // 与 track-scene 的 initialCamera 使用同一套防溢出口径。
  const cameraLimit = Number.MAX_VALUE / 8;
  const span = (min: number, max: number): number => {
    const raw = max - min;
    return Number.isFinite(raw) ? Math.max(1e-3, Math.min(raw, cameraLimit)) : cameraLimit;
  };
  const width = span(bounds.minX, bounds.maxX);
  const height = span(bounds.minY, bounds.maxY);
  const depth = span(bounds.minZ, bounds.maxZ);
  const diagonal = Math.hypot(width, height, depth);
  const distance = (diagonal / 2 / Math.tan((FOV * Math.PI) / 360)) * 0.9;
  const safeDistance = Number.isFinite(distance) ? distance : cameraLimit;
  const [rawCx, rawCy, rawCz] = target;
  const cx = Number.isFinite(rawCx) ? rawCx : 0;
  const cy = Number.isFinite(rawCy) ? rawCy : 0;
  const cz = Number.isFinite(rawCz) ? rawCz : 0;
  const finiteCoordinate = (base: number, delta: number): number => {
    const value = base + delta;
    return Number.isFinite(value) ? value : delta >= 0 ? Number.MAX_VALUE : -Number.MAX_VALUE;
  };
  return [
    finiteCoordinate(cx, Math.sin(yaw) * Math.cos(PITCH) * safeDistance),
    finiteCoordinate(cy, Math.sin(PITCH) * safeDistance),
    finiteCoordinate(cz, Math.cos(yaw) * Math.cos(PITCH) * safeDistance),
  ];
}

/** 单个网格：position/color/index → BufferGeometry，卸载时延迟释放 */
function VisualMesh({ buffer }: { buffer: VisualMeshBuffer }) {
  const geometry = useMemo(() => {
    if (buffer.indices.length === 0) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(buffer.positions, 3));
    g.setAttribute("color", new THREE.BufferAttribute(buffer.colors, 3));
    g.setIndex(new THREE.BufferAttribute(buffer.indices, 1));
    return g;
  }, [buffer]);

  const mountedRef = useRef(false);
  const currentRef = useRef<THREE.BufferGeometry | null>(null);
  const previousRef = useRef<THREE.BufferGeometry | null>(null);

  // StrictMode 会「卸载再挂载」一次：延迟到微任务再释放，避免把仍在使用的几何体销毁。
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      const toDispose = currentRef.current;
      queueMicrotask(() => {
        if (!mountedRef.current) toDispose?.dispose();
      });
    };
  }, []);

  useEffect(() => {
    const previous = previousRef.current;
    if (previous && previous !== geometry) previous.dispose();
    previousRef.current = geometry;
    currentRef.current = geometry;
  }, [geometry]);

  if (!geometry) return null;
  const material = visualMeshMaterialProps(buffer);
  return (
    <mesh geometry={geometry} renderOrder={buffer.renderOrder ?? 0}>
      <meshBasicMaterial
        vertexColors
        transparent={material.transparent}
        opacity={material.opacity}
        depthWrite={material.depthWrite}
        polygonOffset={material.polygonOffset}
        polygonOffsetFactor={material.polygonOffsetFactor}
        polygonOffsetUnits={material.polygonOffsetUnits}
        toneMapped={false}
        side={THREE.DoubleSide}
      />
    </mesh>
  );
}

interface LabelTexture {
  texture: THREE.Texture;
  width: number;
  height: number;
}

/** 共享同文案的标注贴图，避免重复模块各建一张 Canvas 与 GPU 纹理。 */
const labelTextureCache = new Map<string, LabelTexture>();

/** Reuse a bounded cache without retaining an unbounded stream of distinct keys. */
export function cachedByText<T>(cache: Map<string, T>, text: string, create: () => T, limit = 512): T {
  if (!(cache instanceof Map)) return create();
  if (!Number.isFinite(limit) || limit <= 0) return create();
  const cached = cache.get(text);
  if (cached !== undefined) return cached;
  const value = create();
  if (cache.size >= limit) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  cache.set(text, value);
  return value;
}

function labelTexture(text: string): LabelTexture {
  return cachedByText(labelTextureCache, text, () => createLabelTexture(text));
}

/** 用 Canvas 生成标注贴图，避免 drei Html 的 DOM portal 在渲染期同步卸载 */
function createLabelTexture(text: string): LabelTexture {
  const fallback: LabelTexture = { texture: new THREE.Texture(), width: 1, height: 1 };
  if (typeof document === "undefined") return fallback;
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) return fallback;

  const font = '600 26px ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif';
  const paddingX = 18;
  const height = 44;
  ctx.font = font;
  const width = Math.ceil(ctx.measureText(text).width + paddingX * 2);
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = width * dpr;
  canvas.height = height * dpr;
  ctx.scale(dpr, dpr);

  const radius = height / 2;
  ctx.beginPath();
  ctx.moveTo(radius, 0);
  ctx.lineTo(width - radius, 0);
  ctx.quadraticCurveTo(width, 0, width, radius);
  ctx.lineTo(width, height - radius);
  ctx.quadraticCurveTo(width, height, width - radius, height);
  ctx.lineTo(radius, height);
  ctx.quadraticCurveTo(0, height, 0, height - radius);
  ctx.lineTo(0, radius);
  ctx.quadraticCurveTo(0, 0, radius, 0);
  ctx.closePath();
  ctx.fillStyle = "rgba(15, 30, 51, 0.92)";
  ctx.fill();
  ctx.strokeStyle = "rgba(125, 211, 252, 0.85)";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.font = font;
  ctx.fillStyle = "#e0f2fe";
  ctx.textBaseline = "middle";
  ctx.fillText(text, paddingX, height / 2 + 1);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return { texture, width, height };
}

/** 标注：从锚点引一条短线，顶端是名称标签；尺寸随模型跨度自适应 */
function LabelSprite({ label, span }: { label: KLVisualLabel; span: number }) {
  const text = visualLabelText(label);
  const image = useMemo(() => labelTexture(text), [text]);
  const lift = Math.max(0.02, Math.min(span * 0.035, 0.35));
  const leaderPoints = useMemo<[number, number, number][]>(() => [[0, 0, 0], [0, lift, 0]], [lift]);

  const point = label.point;
  if (!point) return null;
  if (!Number.isFinite(point.x) || !Number.isFinite(point.y) || !Number.isFinite(point.z ?? 0)) return null;

  const [x, y, z] = scenePointToWorld(point);
  // 长赛道用 span 限制相对尺寸，单零件也不会因固定像素比例把标签撑得过大。
  const spriteWidth = Math.min(span * 0.3, Math.max(span * 0.06, image.width * LABEL_PIXEL_SCALE));
  const spriteHeight = spriteWidth * (image.height / image.width);

  return (
    <group position={[x, y, z]}>
      <Line points={leaderPoints} color="#7dd3fc" lineWidth={1.4} />
      <sprite
        position={[0, lift + spriteHeight / 2, 0]}
        scale={[spriteWidth, spriteHeight, 1]}
        renderOrder={20}
      >
        <spriteMaterial map={image.texture} transparent depthTest={false} depthWrite={false} toneMapped={false} />
      </sprite>
    </group>
  );
}

type OrbitControlsRef = ElementRef<typeof OrbitControls>;

/** 相机定位：首次进入或切换零件时取景，同一零件内用户旋转不打扰 */
function CameraRig({
  bounds,
  controls,
  yaw,
  frameKey,
}: {
  bounds: VisualBounds;
  controls: React.RefObject<OrbitControlsRef | null>;
  yaw: number;
  frameKey: string | KLVisualScene;
}) {
  const { camera } = useThree();
  const fittedRef = useRef<string | KLVisualScene | null>(null);

  useEffect(() => {
    if (fittedRef.current === frameKey) return;
    fittedRef.current = frameKey;
    const target = boundsCenter(bounds);
    const [x, y, z] = initialCamera(bounds, target, yaw);
    camera.position.set(x, y, z);
    const center = new THREE.Vector3(...target);
    const current = controls.current;
    if (current) {
      current.target.copy(center);
      current.update();
    } else {
      camera.lookAt(center);
    }
  }, [bounds, camera, controls, frameKey, yaw]);

  return null;
}

export interface VisualSceneProps {
  /** 江门 Canvas 同源场景，由 buildVisualScene 生成 */
  scene: KLVisualScene;
  /** 零件标识：切换零件时相机重新取景；缺省时按 scene 引用判断 */
  trackId?: string;
  /** 是否显示名称标注 */
  showLabels?: boolean;
  /** 编辑器当前选中模块（uid 与同源场景的 moduleId 一致） */
  selectedUid?: string | null;
  /** 多选时其余选中模块 */
  selectedUids?: readonly string[];
  /** 截图回调引用：写入后可通过该引用把当前 3D 画面导出为 PNG dataURL */
  captureRef?: RefObject<(() => string | null) | null>;
  /** 是否需要导出 PNG；仅此时开启 preserveDrawingBuffer，避免图鉴页无谓的性能开销。 */
  glCapture?: boolean;
}

/** 与江门 Canvas 3D 同源的可自由环绕预览：深蓝背景、柔和光照、环绕 / 缩放 / 平移相机 */
export function VisualScene({ scene, trackId, showLabels = true, selectedUid, selectedUids, captureRef, glCapture = false }: VisualSceneProps) {
  const controls = useRef<OrbitControlsRef>(null);
  const geometry = useMemo(() => buildVisualGeometry(scene), [scene]);
  const highlightUids = useMemo(() => collectHighlightUids(selectedUid, selectedUids), [selectedUid, selectedUids]);
  const highlight = useMemo(() => buildVisualHighlight(scene, highlightUids), [scene, highlightUids]);
  const bounds = useMemo(() => safeVisualBounds(geometry.bounds), [geometry.bounds]);
  const [cx, cy, cz] = boundsCenter(bounds);
  const span = safeBoundsSpan(bounds);
  const labels = useMemo(() => collectSceneLabels(scene, showLabels), [scene, showLabels]);
  const glRef = useRef<THREE.WebGLRenderer | null>(null);

  useEffect(() => {
    if (!captureRef) return;
    captureRef.current = () => {
      const canvas = glRef.current?.domElement;
      return canvas ? canvas.toDataURL("image/png") : null;
    };
    return () => {
      captureRef.current = null;
    };
  }, [captureRef]);

  return (
    <div className="absolute inset-0 touch-none" style={{ backgroundColor: VISUAL_SCENE_BACKGROUND }}>
      <Canvas
        camera={{ fov: FOV, near: 0.01, far: Math.max(500, span * 40) }}
        dpr={[1, 2]}
        gl={{ preserveDrawingBuffer: Boolean(glCapture) }}
        onCreated={({ gl }) => { glRef.current = gl; }}
      >
        <color attach="background" args={[VISUAL_SCENE_BACKGROUND]} />
        {geometry.meshes.map((buffer) => (
          <VisualMesh key={buffer.key} buffer={buffer} />
        ))}
        {highlight && <VisualMesh key={highlight.key} buffer={highlight} />}
        {labels.map((label, index) => (
          <LabelSprite key={`${label.moduleId ?? "label"}-${index}`} label={label} span={span} />
        ))}
        <OrbitControls
          ref={controls}
          makeDefault
          enableDamping
          dampingFactor={0.08}
          minDistance={span * 0.3}
          maxDistance={span * 30}
          maxPolarAngle={Math.PI / 2 - 0.02}
          target={[cx, cy, cz]}
        />
        <CameraRig
          bounds={bounds}
          controls={controls}
          yaw={resolveSceneYaw(scene.previewYaw)}
          frameKey={trackId ?? scene}
        />
      </Canvas>
      <div className="pointer-events-none absolute bottom-3 left-3 rounded-md bg-slate-900/70 px-2.5 py-1.5 text-[11px] leading-tight text-slate-300">
        拖动旋转 · 滚轮缩放 · 右键/双指平移
      </div>
    </div>
  );
}
