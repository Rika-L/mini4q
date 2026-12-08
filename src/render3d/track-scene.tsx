"use client";

import { Canvas, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import { useEffect, useMemo, useRef, type ElementRef } from "react";
import * as THREE from "three";
import type { TrackLayout } from "@/core/geom";
import { buildTrackMesh, type MeshBuffers, type MeshColorMode } from "./geometry";

/**
 * 3D 预览场景：赛道用几何内核的采样结果构建，和 2D 画布完全一致。
 * 相机由 OrbitControls 控制，鼠标左键 / 单指拖动 360° 环绕，滚轮 / 双指缩放，右键 / 双指平移。
 */

/** 根据赛道占地自动计算相机初始位置：45° 俯视，整条赛道尽量充满画面 */
function initialCamera(bounds: TrackLayout["stats"]["bounds"]): [number, number, number] {
  const w = Math.max(1.2, (bounds.maxX - bounds.minX) / 100);
  const h = Math.max(1.2, (bounds.maxY - bounds.minY) / 100);
  // 45° FOV 下，让较长的那条边约占视野高度的 70%
  const distance = (Math.max(w, h) / 0.7 / 2) * 1.3;
  const cx = (bounds.minX + bounds.maxX) / 200;
  const cz = -(bounds.minY + bounds.maxY) / 200;
  return [cx + distance * 0.5, distance * 0.8, cz + distance * 0.7];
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
        roughness={0.72}
        metalness={0.05}
        side={THREE.DoubleSide}
      />
    </mesh>
  );
}

/** 赛道：路面、车道线、护边、起跑线、选中高亮 */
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
      <Mesh buffers={mesh.laneLines} color="#94a3b8" />
      <Mesh buffers={mesh.edges} color="#f8fafc" />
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
  const size = Math.max(4, (layout.stats.bounds.maxX - layout.stats.bounds.minX) / 100 + 4);

  return (
    <div className="absolute inset-0 bg-[#0f172a]">
      <Canvas shadows camera={{ fov: 45, near: 0.1, far: 500 }} dpr={[1, 2]}>
        <color attach="background" args={["#0f172a"]} />
        <fog attach="fog" args={["#0f172a", 30, 120]} />
        <hemisphereLight intensity={0.65} color="#ffffff" groundColor="#334155" />
        <directionalLight
          position={[8, 14, 6]}
          intensity={1.6}
          castShadow
          shadow-mapSize={[2048, 2048]}
          shadow-camera-left={-20}
          shadow-camera-right={20}
          shadow-camera-top={20}
          shadow-camera-bottom={-20}
        />
        <gridHelper args={[100, 100, "#334155", "#1e293b"]} position={[0, -0.02, 0]} />
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[centerX, -0.03, centerZ]} receiveShadow>
          <planeGeometry args={[size, size]} />
          <meshStandardMaterial color="#1e293b" roughness={1} />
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
    </div>
  );
}
