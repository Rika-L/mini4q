"use client";

import { Canvas, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import { useEffect, useMemo, useRef, type ElementRef } from "react";
import * as THREE from "three";
import type { TrackLayout } from "@/core/geom";
import { buildTrackMesh, HEIGHT_SCALE, ROAD_THICKNESS, type MeshBuffers, type MeshColorMode } from "./geometry";

/**
 * 3D 预览场景：赛道用几何内核的采样结果构建，和 2D 画布同一份数据。
 * 相机由 OrbitControls 控制，鼠标左键 / 单指拖动 360° 环绕，滚轮 / 双指缩放，右键 / 双指平移。
 *
 * 立体表现：35 mm 厚赛道板、50 mm 凸起护墙、坡道下方的实体支座、坡面横向防滑纹；
 * 高度按 HEIGHT_SCALE 放大，便于看清上坡与立体交叉（界面上有说明）。
 */

/** 根据赛道占地自动计算相机初始位置：等轴测俯视，整条赛道完整进入画面 */
function initialCamera(bounds: TrackLayout["stats"]["bounds"]): [number, number, number] {
  const w = Math.max(1.2, (bounds.maxX - bounds.minX) / 100);
  const h = Math.max(1.2, (bounds.maxY - bounds.minY) / 100);
  // 按占地对角线取景：45° FOV 下留出约 15% 边距，赛道不会被裁掉
  const diagonal = Math.hypot(w, h);
  const fov = (45 * Math.PI) / 180;
  const distance = ((diagonal / 2) / Math.tan(fov / 2)) * 1.15;
  // 等轴测方向（右前上方），归一化后按距离缩放
  const dir = new THREE.Vector3(0.62, 0.9, 0.78).normalize().multiplyScalar(distance);
  const cx = (bounds.minX + bounds.maxX) / 200;
  const cz = -(bounds.minY + bounds.maxY) / 200;
  return [cx + dir.x, dir.y, cz + dir.z];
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
        roughness={0.78}
        metalness={0.02}
        side={THREE.DoubleSide}
      />
    </mesh>
  );
}

/** 赛道：路面与底座、凸起护墙、车道线、护边、坡道防滑纹、起跑线、选中高亮 */
function TrackModel({
  layout,
  mode,
  selectedUid,
}: {
  layout: TrackLayout;
  mode: MeshColorMode;
  selectedUid: string | null;
}) {
  const mesh = useMemo(() => buildTrackMesh(layout, mode, selectedUid), [layout, mode, selectedUid]);
  return (
    <group>
      <Mesh buffers={mesh.road} />
      <Mesh buffers={mesh.walls} />
      <Mesh buffers={mesh.laneLines} color="#8ea0b5" />
      <Mesh buffers={mesh.edges} color="#ffffff" />
      <Mesh buffers={mesh.stripes} color="#ffffff" />
      <Mesh buffers={mesh.startLine} color="#1e293b" />
      {mesh.selected && <Mesh buffers={mesh.selected} color="#38bdf8" opacity={0.85} />}
    </group>
  );
}

type OrbitControlsRef = ElementRef<typeof OrbitControls>;

/** 相机定位：首次进入 3D 时把整条赛道放进视野；用户旋转后不再自动干预 */
function CameraRig({ bounds, controls }: { bounds: TrackLayout["stats"]["bounds"]; controls: React.RefObject<OrbitControlsRef | null> }) {
  const { camera } = useThree();
  const fitted = useRef(false);

  useEffect(() => {
    if (fitted.current) return;
    fitted.current = true;
    const center = new THREE.Vector3(
      (bounds.minX + bounds.maxX) / 200,
      0,
      -(bounds.minY + bounds.maxY) / 200,
    );
    const [x, y, z] = initialCamera(bounds);
    camera.position.set(x, y, z);
    const current = controls.current;
    if (current) {
      current.target.copy(center);
      current.update();
    } else {
      camera.lookAt(center);
    }
  }, [bounds, camera, controls]);

  return null;
}

export interface TrackSceneProps {
  layout: TrackLayout;
  colorMode: MeshColorMode;
  selectedUid: string | null;
}

/** 3D 预览视图：钢蓝色背景、网格地面、柔和光照与可自由环绕的相机 */
export function TrackScene({ layout, colorMode, selectedUid }: TrackSceneProps) {
  const controls = useRef<OrbitControlsRef>(null);
  const centerX = (layout.stats.bounds.minX + layout.stats.bounds.maxX) / 200;
  const centerZ = -(layout.stats.bounds.minY + layout.stats.bounds.maxY) / 200;
  const size = Math.max(4, (layout.stats.bounds.maxX - layout.stats.bounds.minX) / 100 + 3);
  const sizeZ = Math.max(4, (layout.stats.bounds.maxY - layout.stats.bounds.minY) / 100 + 3);

  return (
    <div className="absolute inset-0 bg-[#111c2e]">
      <Canvas shadows camera={{ fov: 45, near: 0.1, far: 500 }} dpr={[1, 2]}>
        <color attach="background" args={["#111c2e"]} />
        <fog attach="fog" args={["#111c2e", 40, 140]} />
        <ambientLight intensity={0.5} />
        <hemisphereLight intensity={0.75} color="#ffffff" groundColor="#3b4a63" />
        <directionalLight
          position={[9, 16, 7]}
          intensity={1.75}
          castShadow
          shadow-mapSize={[2048, 2048]}
          shadow-camera-left={-20}
          shadow-camera-right={20}
          shadow-camera-top={20}
          shadow-camera-bottom={-20}
          shadow-bias={-0.0004}
        />
        <directionalLight position={[-8, 6, -6]} intensity={0.45} color="#bcd2ff" />
        <gridHelper args={[100, 100, "#2b3a52", "#1d2a3e"]} position={[0, -ROAD_THICKNESS - 0.002, 0]} />
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[centerX, -ROAD_THICKNESS - 0.004, centerZ]} receiveShadow>
          <planeGeometry args={[size, sizeZ]} />
          <meshStandardMaterial color="#26344b" roughness={1} />
        </mesh>
        <TrackModel layout={layout} mode={colorMode} selectedUid={selectedUid} />
        <OrbitControls
          ref={controls}
          makeDefault
          enableDamping
          dampingFactor={0.08}
          minDistance={1}
          maxDistance={120}
          maxPolarAngle={Math.PI / 2 - 0.02}
          target={[centerX, 0, centerZ]}
        />
        <CameraRig bounds={layout.stats.bounds} controls={controls} />
      </Canvas>
      <div className="pointer-events-none absolute bottom-3 left-3 rounded-md bg-slate-900/70 px-2.5 py-1.5 text-[11px] leading-tight text-slate-300">
        3D 高度已放大 {HEIGHT_SCALE} 倍，便于看清上坡与立体交叉（赛道数据不变）
      </div>
    </div>
  );
}
