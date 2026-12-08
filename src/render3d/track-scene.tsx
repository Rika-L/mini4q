"use client";

import { Canvas, useThree } from "@react-three/fiber";
import { Html, Line, OrbitControls } from "@react-three/drei";
import { useEffect, useMemo, useRef, type ElementRef } from "react";
import * as THREE from "three";
import type { TrackLayout } from "@/core/geom";
import { buildTrackFaces, buildTrackMesh, HEIGHT_SCALE, ROAD_THICKNESS, type FaceBounds, type FaceLabel, type MeshBuffers, type MeshColorMode } from "./geometry";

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
function boundsCenter(bounds: FaceBounds): Vec3 {
  return [(bounds.minX + bounds.maxX) / 2, 0, (bounds.minZ + bounds.maxZ) / 2];
}

/** 根据赛道占地计算相机初始位置：整条赛道完整进入画面 */
function initialCamera(bounds: FaceBounds, target: Vec3, archHeading?: number): Vec3 {
  const width = Math.max(1.2, bounds.maxX - bounds.minX);
  const depth = Math.max(1.2, bounds.maxZ - bounds.minZ);
  // 按占地对角线取景：45° FOV 下留出约 20% 边距，赛道不会被裁掉
  const distance = (Math.hypot(width, depth) / 2 / Math.tan((45 * Math.PI) / 360)) * 1.2;
  const [cx, cy, cz] = target;
  if (archHeading !== undefined) {
    // 圆拱朝向两个端口所在的一面。从拱脚外侧取景，能同时看见拱面和后方贴地车道。
    const angle = (archHeading * Math.PI) / 180 + Math.PI / 8;
    return [
      cx - Math.cos(angle) * Math.cos(PITCH) * distance,
      cy + Math.sin(PITCH) * distance,
      cz + Math.sin(angle) * Math.cos(PITCH) * distance,
    ];
  }
  return [
    cx + Math.sin(YAW) * Math.cos(PITCH) * distance,
    Math.sin(PITCH) * distance + bounds.maxY * 0.5,
    cz + Math.cos(YAW) * Math.cos(PITCH) * distance,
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
  if (!geometry) return null;
  return (
    <mesh geometry={geometry} castShadow receiveShadow>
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
}: {
  faces: ReturnType<typeof buildTrackFaces>;
  selectedUid: string | null;
}) {
  const mesh = useMemo(() => buildTrackMesh(faces, selectedUid), [faces, selectedUid]);
  const selectedHasArch = selectedUid !== null && faces.archUids.has(selectedUid);
  return (
    <group>
      <Mesh buffers={mesh.road} />
      <Mesh buffers={mesh.walls} />
      <Mesh buffers={mesh.rails} />
      <Mesh buffers={mesh.paint} />
      {mesh.selected && (selectedHasArch
        ? <Mesh buffers={mesh.selected} />
        : <Mesh buffers={mesh.selected} color="#38bdf8" opacity={0.6} />)}
    </group>
  );
}

/** 难点模块的名称标注：从模块最高处引一条短线，顶端是名称标签；相邻标注高低错开避免重叠 */
function DifficultyLabel({ label, stagger }: { label: FaceLabel; stagger: boolean }) {
  const lift = stagger ? 0.42 : 0.22;
  return (
    <group position={label.anchor}>
      <Line points={[[0, -0.03, 0], [0, lift, 0]]} color="#7dd3fc" lineWidth={1.4} />
      <Html position={[0, lift + 0.05, 0]} center zIndexRange={[30, 0]} style={{ pointerEvents: "none" }}>
        <div className="whitespace-nowrap rounded-full border border-sky-300/80 bg-[#0f1e33]/90 px-2 py-0.5 text-xs leading-5 text-sky-50 shadow-md">
          {label.text}
        </div>
      </Html>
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

/** 相机定位：首次进入 3D 时把整条赛道放进视野；用户旋转后不再自动干预 */
function CameraRig({ bounds, controls, archHeading }: { bounds: FaceBounds; controls: React.RefObject<OrbitControlsRef | null>; archHeading?: number }) {
  const { camera } = useThree();
  const fitted = useRef(false);

  useEffect(() => {
    if (fitted.current) return;
    fitted.current = true;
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
  }, [archHeading, bounds, camera, controls]);

  return null;
}

export interface TrackSceneProps {
  layout: TrackLayout;
  colorMode: MeshColorMode;
  selectedUid: string | null;
  /** 是否显示难点模块的名称标注 */
  showLabels?: boolean;
}

/** 3D 预览视图：深蓝背景、深灰地台、柔和光照与可自由环绕的相机 */
export function TrackScene({ layout, colorMode, selectedUid, showLabels = true }: TrackSceneProps) {
  const controls = useRef<OrbitControlsRef>(null);
  const faces = useMemo(() => buildTrackFaces(layout, colorMode), [layout, colorMode]);
  const singlePiece = layout.pieces.length === 1 ? layout.pieces[0] : undefined;
  const archHeading = singlePiece?.def?.special === "rainbow" ? singlePiece.entry.heading : undefined;
  const [cx, , cz] = boundsCenter(faces.bounds);
  const span = Math.max(4, faces.bounds.maxX - faces.bounds.minX, faces.bounds.maxZ - faces.bounds.minZ);
  // 阴影相机范围随赛道大小变化，整条赛道都在阴影贴图内
  const shadowHalf = Math.min(40, span * 0.9 + 2);

  return (
    <div className="absolute inset-0" style={{ backgroundColor: SCENE_BACKGROUND }}>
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
        <TrackModel faces={faces} selectedUid={selectedUid} />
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
        <CameraRig bounds={faces.bounds} controls={controls} archHeading={archHeading} />
      </Canvas>
      <div className="pointer-events-none absolute bottom-3 left-3 rounded-md bg-slate-900/70 px-2.5 py-1.5 text-[11px] leading-tight text-slate-300">
        3D 高度已放大 {HEIGHT_SCALE} 倍，便于看清上坡与立体交叉（赛道数据不变）
      </div>
    </div>
  );
}
