"use client";

import { Canvas, useThree } from "@react-three/fiber";
import { Line, OrbitControls } from "@react-three/drei";
import { useEffect, useMemo, useRef, type ElementRef } from "react";
import * as THREE from "three";
import type { TrackLayout } from "@/core/geom";
import { buildTrackFaces, buildTrackMesh, finiteMidpoint, HEIGHT_SCALE, ROAD_THICKNESS, type FaceBounds, type FaceLabel, type MeshBuffers, type MeshColorMode } from "./geometry";
import { cachedByText } from "./visual-scene";

/** 仅当所有选中模块都不是拱形时才覆盖为蓝色；多选中的拱形模块要保留自身柔和配色。 */
export function shouldFlattenSelectionColor(
  archUids: ReadonlySet<string>,
  selectedUid: string | null,
  selectedUids?: readonly string[],
): boolean {
  // 拱形集合与多选容器可能来自损坏的 props；非 Set 按空集合、非数组按空列表处理。
  const arches: ReadonlySet<string> = archUids instanceof Set ? archUids : new Set<string>();
  if (selectedUid != null && arches.has(selectedUid)) return false;
  if (Array.isArray(selectedUids)) {
    for (let index = 0; index < selectedUids.length; index++) {
      const uid = selectedUids[index];
      if (uid != null && arches.has(uid)) return false;
    }
  }
  return true;
}

/**
 * 3D 预览场景（three.js + React Three Fiber）。
 *
 * 建模由 `buildTrackFaces` 完成：每条车道一条路面带，车道之间是带白色顶线的矮墙，
 * 最外侧落到地面形成底座；这里只负责光照、地台、相机和难点标注。
 * 相机由 OrbitControls 控制，鼠标左键 / 单指拖动 360° 环绕，滚轮 / 双指缩放，右键 / 双指平移。
 */

/** 初始视角：方位 36°、俯角 28°，接近昆仑四驱 3D 预览的默认取景 */
const YAW = Math.PI / 5;
const PITCH = (28 * Math.PI) / 180;
/** 3D 预览背景色 */
export const SCENE_BACKGROUND = "#101b2b";

type Vec3 = [number, number, number];

/** 包围盒中心（地台与相机的注视点） */
export function boundsCenter(bounds: FaceBounds): Vec3 {
  return [finiteMidpoint(bounds.minX, bounds.maxX), 0, finiteMidpoint(bounds.minZ, bounds.maxZ)];
}

/** 根据赛道占地计算相机初始位置：整条赛道完整进入画面 */
export function initialCamera(bounds: FaceBounds, target: Vec3, archHeading?: number): Vec3 {
  const cameraLimit = Number.MAX_VALUE / 8;
  const rawWidth = bounds.maxX - bounds.minX;
  const rawDepth = bounds.maxZ - bounds.minZ;
  const width = Number.isFinite(rawWidth) ? Math.max(1.2, Math.min(rawWidth, cameraLimit)) : cameraLimit;
  const depth = Number.isFinite(rawDepth) ? Math.max(1.2, Math.min(rawDepth, cameraLimit)) : cameraLimit;
  // 高度也计入取景半径：高坡/拱桥的顶点原本落在 45° FOV 之外。
  // 水平占地仍决定主要距离；额外抬高相机后，沿同一视线后退相同高度，
  // 保证垂直取景不会随赛道变高而收紧。
  const height = Number.isFinite(bounds.maxY) ? Math.max(0, Math.min(bounds.maxY, cameraLimit)) : 0;
  const distance = (Math.hypot(width, depth, height) / 2 / Math.tan((45 * Math.PI) / 360)) * 1.2 + height;
  const [cx, cy, cz] = target;
  const finiteCoordinate = (base: number, delta: number): number => {
    const value = base + delta;
    return Number.isFinite(value) ? value : delta >= 0 ? Number.MAX_VALUE : -Number.MAX_VALUE;
  };
  if (archHeading !== undefined) {
    // 圆拱朝向两个端口所在的一面。从拱脚外侧取景，能同时看见拱面和后方贴地车道。
    const angle = (archHeading * Math.PI) / 180 + Math.PI / 8;
    return [
      finiteCoordinate(cx, -Math.cos(angle) * Math.cos(PITCH) * distance),
      finiteCoordinate(cy, Math.sin(PITCH) * distance),
      finiteCoordinate(cz, Math.sin(angle) * Math.cos(PITCH) * distance),
    ];
  }
  return [
    finiteCoordinate(cx, Math.sin(YAW) * Math.cos(PITCH) * distance),
    finiteCoordinate(0, Math.sin(PITCH) * distance + height * 0.5),
    finiteCoordinate(cz, Math.cos(YAW) * Math.cos(PITCH) * distance),
  ];
}

/** 渲染一组三角网格 */
function Mesh({ buffers, color, opacity = 1 }: { buffers: MeshBuffers; color?: string; opacity?: number }) {
  const geometry = useMemo(() => {
    if (buffers.indices.length === 0) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(buffers.positions, 3));
    g.setAttribute("color", new THREE.BufferAttribute(buffers.colors, 3));
    g.setIndex(new THREE.BufferAttribute(buffers.indices, 1));
    g.computeVertexNormals();
    return g;
  }, [buffers]);
  useEffect(() => () => geometry?.dispose(), [geometry]);
  if (!geometry) return null;
  return (
    <mesh geometry={geometry} castShadow={!color} receiveShadow={!color}>
      <meshStandardMaterial
        vertexColors={!color}
        color={color ?? "#ffffff"}
        transparent={opacity < 1}
        opacity={opacity}
        roughness={0.82}
        metalness={0}
        side={THREE.DoubleSide}
      />
    </mesh>
  );
}

/** 赛道：路面与底座、矮墙、墙顶线、标线、选中高亮 */
function TrackModel({
  faces,
  selectedUid,
  selectedUids,
}: {
  faces: ReturnType<typeof buildTrackFaces>;
  selectedUid: string | null;
  selectedUids?: readonly string[];
}) {
  const mesh = useMemo(() => buildTrackMesh(faces, selectedUid, selectedUids), [faces, selectedUid, selectedUids]);
  const flattenColor = shouldFlattenSelectionColor(faces.archUids, selectedUid, selectedUids);
  return (
    <group>
      <Mesh buffers={mesh.road} />
      <Mesh buffers={mesh.walls} />
      <Mesh buffers={mesh.rails} />
      <Mesh buffers={mesh.paint} />
      {mesh.selected && (flattenColor
        ? <Mesh buffers={mesh.selected} color="#38bdf8" opacity={0.6} />
        : <Mesh buffers={mesh.selected} />)}
    </group>
  );
}

interface LabelTexture {
  texture: THREE.Texture;
  width: number;
  height: number;
}

/** 同文案标签共享 Canvas 与 GPU 贴图：赛道里常有多个同名难点，避免重复绘制与上传。 */
const labelTextureCache = new Map<string, LabelTexture>();

function labelTexture(text: string): LabelTexture {
  return cachedByText(labelTextureCache, text, () => createLabelTexture(text));
}

/** 世界单位 / 标签像素；文字仍保持清晰，但不会随相机距离改变大小 */
const LABEL_PIXEL_SCALE = 0.0055;

/** 用 Canvas 生成标注贴图，避免 drei Html 的 DOM portal 在渲染期同步卸载 */
function createLabelTexture(text: string): LabelTexture {
  const fallback: LabelTexture = { texture: new THREE.Texture(), width: 1, height: 1 };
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

/** 难点模块的名称标注：从模块最高处引一条短线，顶端是名称标签；相邻标注高低错开避免重叠 */
function DifficultyLabel({ label, stagger }: { label: FaceLabel; stagger: boolean }) {
  const lift = stagger ? 0.42 : 0.22;
  const image = useMemo(() => labelTexture(label.text), [label.text]);
  const leaderPoints = useMemo<[number, number, number][]>(() => [[0, -0.03, 0], [0, lift, 0]], [lift]);

  return (
    <group position={label.anchor}>
      <Line points={leaderPoints} color="#7dd3fc" lineWidth={1.4} />
      {image && (
        <sprite
          position={[0, lift + 0.18, 0]}
          scale={[image.width * LABEL_PIXEL_SCALE, image.height * LABEL_PIXEL_SCALE, 1]}
          renderOrder={20}
        >
          <spriteMaterial map={image.texture} transparent depthTest={false} depthWrite={false} toneMapped={false} />
        </sprite>
      )}
    </group>
  );
}

/** 地台：比赛道占地略大的深灰色薄板，边缘露出一点厚度 */
function GroundPlate({ bounds }: { bounds: FaceBounds }) {
  const margin = 0.35;
  const width = Math.max(1, bounds.maxX - bounds.minX) + margin * 2;
  const depth = Math.max(1, bounds.maxZ - bounds.minZ) + margin * 2;
  const [cx, , cz] = boundsCenter(bounds);
  const thickness = 0.04;
  return (
    <group position={[cx, -ROAD_THICKNESS - thickness, cz]}>
      <mesh receiveShadow position={[0, thickness / 2, 0]}>
        <boxGeometry args={[width, thickness, depth]} />
        <meshStandardMaterial color="#2b3644" roughness={1} />
      </mesh>
      <mesh position={[0, thickness + 0.001, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[width - 0.06, depth - 0.06]} />
        <meshStandardMaterial color="#242e3a" roughness={1} />
      </mesh>
    </group>
  );
}

type OrbitControlsRef = ElementRef<typeof OrbitControls>;

/** 相机定位：首次进入 3D 或切换到另一条赛道时取景；同一赛道内编辑与用户旋转都不打扰 */
function CameraRig({ bounds, controls, archHeading, trackId }: { bounds: FaceBounds; controls: React.RefObject<OrbitControlsRef | null>; archHeading?: number; trackId: string }) {
  const { camera } = useThree();
  const fittedId = useRef<string | null>(null);

  useEffect(() => {
    if (fittedId.current === trackId) return;
    fittedId.current = trackId;
    const target = boundsCenter(bounds);
    if (archHeading !== undefined) target[1] = bounds.maxY * 0.45;
    const [x, y, z] = initialCamera(bounds, target, archHeading);
    camera.position.set(x, y, z);
    const center = new THREE.Vector3(...target);
    const current = controls.current;
    if (current) {
      current.target.copy(center);
      current.update();
    } else {
      camera.lookAt(center);
    }
  }, [archHeading, bounds, camera, controls, trackId]);

  return null;
}

export interface TrackSceneProps {
  layout: TrackLayout;
  colorMode: MeshColorMode;
  selectedUid: string | null;
  /** 多选时其余选中模块，3D 中一起高亮 */
  selectedUids?: readonly string[];
  /** 是否显示难点模块的名称标注 */
  showLabels?: boolean;
  /** 赛道标识：切换赛道时相机重新取景 */
  trackId: string;
}

/** 3D 预览视图：深蓝背景、深灰地台、柔和光照与可自由环绕的相机 */
export function TrackScene({ layout, colorMode, selectedUid, selectedUids, showLabels = true, trackId }: TrackSceneProps) {
  const controls = useRef<OrbitControlsRef>(null);
  const faces = useMemo(() => buildTrackFaces(layout, colorMode), [layout, colorMode]);
  const singlePiece = layout.pieces.length === 1 ? layout.pieces[0] : undefined;
  const archHeading = singlePiece?.def?.special === "rainbow" ? singlePiece.entry.heading : undefined;
  const [cx, , cz] = boundsCenter(faces.bounds);
  const span = Math.max(4, faces.bounds.maxX - faces.bounds.minX, faces.bounds.maxZ - faces.bounds.minZ);
  // 阴影相机范围随赛道大小变化，整条赛道都在阴影贴图内
  const shadowHalf = Math.min(40, span * 0.9 + 2);

  return (
    <div className="absolute inset-0 touch-none" style={{ backgroundColor: SCENE_BACKGROUND }}>
      <Canvas shadows camera={{ fov: 45, near: 0.05, far: 500 }} dpr={[1, 2]}>
        <color attach="background" args={[SCENE_BACKGROUND]} />
        <fog attach="fog" args={[SCENE_BACKGROUND, span * 6, span * 16]} />
        <ambientLight intensity={0.85} />
        <hemisphereLight intensity={0.55} color="#ffffff" groundColor="#1c2733" />
        <directionalLight
          position={[cx + 6, 14, cz + 5]}
          intensity={1.15}
          castShadow
          shadow-mapSize={[2048, 2048]}
          shadow-camera-left={-shadowHalf}
          shadow-camera-right={shadowHalf}
          shadow-camera-top={shadowHalf}
          shadow-camera-bottom={-shadowHalf}
          shadow-camera-near={1}
          shadow-camera-far={60}
          // 矮墙、墙顶线只有几毫米宽，normalBias 把采样点沿法线推开，避免薄几何体自阴影出现斑点
          shadow-bias={-0.0001}
          shadow-normalBias={0.05}
        />
        <directionalLight position={[cx - 8, 6, cz - 7]} intensity={0.3} color="#bcd2ff" />
        <GroundPlate bounds={faces.bounds} />
        <TrackModel faces={faces} selectedUid={selectedUid} selectedUids={selectedUids} />
        {showLabels && faces.labels.map((label, index) => <DifficultyLabel key={label.pieceUid} label={label} stagger={index % 2 === 1} />)}
        <OrbitControls
          ref={controls}
          makeDefault
          enableDamping
          dampingFactor={0.08}
          minDistance={0.8}
          maxDistance={120}
          maxPolarAngle={Math.PI / 2 - 0.02}
          target={[cx, 0, cz]}
        />
        <CameraRig bounds={faces.bounds} controls={controls} archHeading={archHeading} trackId={trackId} />
      </Canvas>
      <div className="pointer-events-none absolute bottom-3 left-3 rounded-md bg-slate-900/70 px-2.5 py-1.5 text-[11px] leading-tight text-slate-300">
        3D 高度已放大 {HEIGHT_SCALE} 倍，便于看清上坡与立体交叉（赛道数据不变）
      </div>
    </div>
  );
}
