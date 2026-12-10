"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import { useEffect, useMemo, useRef, type ElementRef } from "react";
import * as THREE from "three";
import type { KLVisualScene } from "@/jiangmen/types";
import { useSim3dStore } from "@/state/sim3d-store";
import type { Sim3dCameraMode, Sim3dTelemetry } from "./types";
import { startPose } from "./colliders";
import { cacheVisualPaths, livePose } from "./path-cache";
import { buildGuide, cacheGuide, getCachedGuide } from "./guide";
import { VISUAL_SCENE_BACKGROUND } from "@/render3d/visual-scene";
import { buildVisualGeometry, type VisualMeshBuffer } from "@/render3d/visual-geometry";
import { PhysicsWorld, PhysicsVehicle, resetPhysicsEvents } from "./physics-vehicle";

/** 车体中心到路面的高度 */
const CAR_HEIGHT = 0.05;
/** 模拟视图里地板下沉量（米）：避免与贴地车道共面遮挡 */
const GROUND_DROP = 0.25;
/** 用与 VisualScene 相同的顶点色材质绘制赛道 */
function StaticMesh({ buffer }: { buffer: VisualMeshBuffer }) {
  const geometry = useMemo(() => {
    if (buffer.indices.length === 0) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(buffer.positions, 3));
    g.setAttribute("color", new THREE.BufferAttribute(buffer.colors, 3));
    g.setIndex(new THREE.BufferAttribute(buffer.indices, 1));
    return g;
  }, [buffer]);
  if (!geometry) return null;
  // 江门场景的 ground 面在 z=0，与贴地车道共面；模拟视图里下沉一点，
  // 让赛道（尤其彩虹换道器的贴地车道）完整露出，形成清晰的台面层次。
  const isGround = buffer.key === "ground";
  return (
    <mesh geometry={geometry} position={isGround ? [0, -GROUND_DROP, 0] : undefined} renderOrder={buffer.renderOrder ?? 0}>
      <meshBasicMaterial vertexColors side={THREE.DoubleSide} toneMapped={false} />
    </mesh>
  );
}

/**
 * 车辆：显式创建 Rapier 刚体与 raycast vehicle controller。
 *
 * 小车的位姿完全由物理引擎决定，页面只读取刚体 transform 驱动相机。
 */
/** 事件冷却：同类事件至少间隔 2 s，避免每帧刷屏 */
type OrbitControlsRef = ElementRef<typeof OrbitControls>;

/**
 * 相机状态：把可变对象全部收进 ref，避免 lint 把 hook 返回的 camera/controls 当成不可变值。
 * 所有 mutation 都在这个普通对象的方法里完成，React Compiler 不会追踪到 hook 返回值。
 */
interface CameraDriver {
  camera: THREE.Camera;
  controls: OrbitControlsRef | null;
  saved: { position: THREE.Vector3; target: THREE.Vector3; fov: number } | null;
  lookAt: THREE.Vector3;
}

function fitCamera(driver: CameraDriver, cx: number, cy: number, cz: number, span: number) {
  const distance = Math.max(2, span * 0.9);
  driver.camera.position.set(cx + distance * 0.55, distance * 0.75, cz + distance * 0.55);
  if (driver.controls) {
    driver.controls.target.set(cx, cy, cz);
    driver.controls.update();
  } else {
    driver.camera.lookAt(cx, cy, cz);
  }
}

function setCameraMode(driver: CameraDriver, mode: Sim3dCameraMode) {
  const { camera, controls } = driver;
  if (!controls) return;
  const perspective = camera as THREE.PerspectiveCamera;
  if (mode === "onboard") {
    if (!driver.saved) {
      driver.saved = { position: camera.position.clone(), target: controls.target.clone(), fov: perspective.fov };
    }
    controls.enabled = false;
    perspective.fov = 78;
  } else {
    if (driver.saved) {
      camera.position.copy(driver.saved.position);
      controls.target.copy(driver.saved.target);
      perspective.fov = driver.saved.fov;
      driver.saved = null;
    }
    controls.enabled = true;
    controls.update();
  }
  perspective.updateProjectionMatrix();
}

function driveCamera(driver: CameraDriver, mode: Sim3dCameraMode, telemetry: Sim3dTelemetry) {
  const { camera, controls } = driver;
  const p = new THREE.Vector3(...telemetry.position);
  const q = new THREE.Quaternion(...telemetry.quaternion);
  if (mode === "onboard") {
    // 车载：贴近车头，视线沿水平前进方向；拱桥翻顶时视角仍朝向行进方向
    const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
    forward.y = 0;
    if (forward.lengthSq() < 1e-8) forward.set(0, 0, 1);
    forward.normalize();
    const eye = p.clone().add(new THREE.Vector3(0, CAR_HEIGHT + 0.04, 0)).addScaledVector(forward, 0.18);
    camera.position.copy(eye);
    driver.lookAt.copy(eye).addScaledVector(forward, 2);
    camera.lookAt(driver.lookAt);
    const perspective = camera as THREE.PerspectiveCamera;
    const targetFov = 78 + Math.min(8, telemetry.speed * 1.2);
    perspective.fov += (targetFov - perspective.fov) * 0.1;
    perspective.updateProjectionMatrix();
  } else {
    // 第三人称：车后上方，用世界坐标的水平朝向，避免斜坡/翻顶时相机乱转
    const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
    forward.y = 0;
    if (forward.lengthSq() < 1e-8) forward.set(0, 0, 1);
    forward.normalize();
    const target = p.clone().add(new THREE.Vector3(0, CAR_HEIGHT, 0));
    // 俯视跟随：相机在车后上方足够高处，避免拱桥/坡道处钻到路面下方
    const desired = target.clone().addScaledVector(forward, -0.9).add(new THREE.Vector3(0, 1.6, 0));
    camera.position.lerp(desired, 0.12);
    if (controls) {
      controls.target.lerp(target, 0.15);
      controls.update();
    }
  }
}

/** 相机：自由环绕 / 第三人称跟随 / 车载第一人称，三者互斥 */
function CameraRig({ controls, centerX, centerY, centerZ, span }: {
  controls: React.RefObject<OrbitControlsRef | null>;
  centerX: number; centerY: number; centerZ: number; span: number;
}) {
  const { camera } = useThree();
  const mode = useSim3dStore((state) => state.cameraMode);
  const driver = useRef<CameraDriver>({
    camera,
    controls: null,
    saved: null,
    lookAt: new THREE.Vector3(),
  });
  const fitted = useRef(false);

  useEffect(() => {
    driver.current.controls = controls.current;
    if (fitted.current) return;
    fitted.current = true;
    fitCamera(driver.current, centerX, centerY, centerZ, span);
  }, [centerX, centerY, centerZ, span, controls]);

  useEffect(() => {
    setCameraMode(driver.current, mode);
  }, [mode]);

  useFrame(() => {
    if (mode === "orbit") return;
    // 逐帧读物理车实时位姿，避免 store telemetry 100ms 节流造成相机阶梯跟随
    if (!livePose.ready) return;
    driveCamera(driver.current, mode, {
      position: [livePose.x, livePose.y, livePose.z],
      quaternion: [livePose.qx, livePose.qy, livePose.qz, livePose.qw],
      speed: livePose.speed,
      airborne: false, uid: null, t: 0,
    });
  });
  return null;
}

/** 重置时清空物理事件冷却与圈速状态 */
export function resetSim3dRuntime() {
  resetPhysicsEvents();
}

/** 重置时清空事件冷却与圈速状态；物理世界由 Vehicle 的 key 变化重新挂载 */
function ResetController({ resetKey }: { resetKey: number }) {
  useEffect(() => {
    resetSim3dRuntime();
  }, [resetKey]);
  return null;
}

export interface Sim3dSceneProps {
  scene: KLVisualScene;
  layout: import("@/jiangmen/types").KLLayout;
  /** 核心布局：提供行驶顺序（joinedPairs）与模块 uid */
  coreLayout: import("@/core/geom").TrackLayout;
  trackId: string;
  resetKey: number;
}

function SceneContents({ scene, layout, resetKey }: Omit<Sim3dSceneProps, "trackId" | "coreLayout">) {
  const geometry = useMemo(() => buildVisualGeometry(scene), [scene]);
  const pose = useMemo(() => startPose(layout), [layout]);
  const controls = useRef<OrbitControlsRef>(null);
  const cameraBounds = useMemo(() => {
    const b = geometry.bounds;
    if (!Number.isFinite(b.minX)) return { center: [0, 0, 0] as [number, number, number], span: 5 };
    return {
      center: [(b.minX + b.maxX) / 2, (b.minY + b.maxY) / 2, (b.minZ + b.maxZ) / 2] as [number, number, number],
      span: Math.max(1, b.maxX - b.minX, b.maxZ - b.minZ),
    };
  }, [geometry.bounds]);
  if (!pose) return null;

  return (
    <>
      <color attach="background" args={[VISUAL_SCENE_BACKGROUND]} />
      <ambientLight intensity={0.85} />
      <hemisphereLight intensity={0.55} color="#ffffff" groundColor="#1c2733" />
      <directionalLight position={[2, 6, 3]} intensity={1.1} castShadow />
      {geometry.meshes.map((buffer) => <StaticMesh key={buffer.key} buffer={buffer} />)}
      <PhysicsWorld scene={scene}>
        <PhysicsVehicle key={resetKey} scene={scene} startX={pose.position[0]} startY={pose.position[1]} startZ={pose.position[2]} yaw={pose.yaw} />
      </PhysicsWorld>
      <ResetController resetKey={resetKey} />
      <OrbitControls ref={controls} makeDefault enableDamping target={[0, 0, 0]} maxPolarAngle={Math.PI / 2 - 0.02} />
      <CameraRig controls={controls} centerX={cameraBounds.center[0]} centerY={cameraBounds.center[1]} centerZ={cameraBounds.center[2]} span={cameraBounds.span} />
    </>
  );
}

/** 3D 刚体模拟场景：同源赛道视觉 + Rapier 物理 + 车辆 */
export function Sim3dScene({ scene, layout, coreLayout, trackId, resetKey }: Sim3dSceneProps) {
  // 在组件顶层构建并缓存引导数据，Vehicle 通过字符串 id 读取，绕开对象 prop 丢失问题
  if (!getCachedGuide()) cacheGuide(buildGuide(layout));
  // 三维路面路径：按 joinedPairs 行驶顺序 + 同源 road 面高度
  cacheVisualPaths(coreLayout, layout, scene, useSim3dStore.getState().lane);
  return (
    <div className="absolute inset-0 touch-none" style={{ backgroundColor: VISUAL_SCENE_BACKGROUND }}>
      <Canvas key={trackId} shadows camera={{ fov: 48, near: 0.02, far: 500 }} dpr={[1, 2]}>
        <SceneContents scene={scene} layout={layout} resetKey={resetKey} />
      </Canvas>
      <div className="pointer-events-none absolute bottom-3 left-3 rounded-md bg-slate-900/70 px-2.5 py-1.5 text-[11px] leading-tight text-slate-300">
        Rapier 刚体模拟 · 拖动环绕 · 滚轮缩放 · 右键平移
      </div>
    </div>
  );
}
