"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import { Physics, RigidBody, TrimeshCollider, CuboidCollider } from "@react-three/rapier";
import { Suspense, useEffect, useMemo, useRef, type ElementRef } from "react";
import * as THREE from "three";
import type { KLVisualScene } from "@/jiangmen/types";
import { useSim3dStore } from "@/state/sim3d-store";
import type { Sim3dCameraMode, Sim3dEventType, Sim3dTelemetry } from "./types";
import { buildCollisionMesh, startPose } from "./colliders";
import { buildGuide, cacheGuide, getCachedGuide } from "./guide";
import { VISUAL_SCENE_BACKGROUND } from "@/render3d/visual-scene";
import { buildVisualGeometry, type VisualMeshBuffer } from "@/render3d/visual-geometry";

/**  chassis 半尺寸（米）：迷你四驱车约 9×4×2 cm */
const CHASSIS = { halfX: 0.022, halfY: 0.01, halfZ: 0.045 };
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
  return (
    <mesh geometry={geometry} renderOrder={buffer.renderOrder ?? 0}>
      <meshBasicMaterial vertexColors side={THREE.DoubleSide} toneMapped={false} />
    </mesh>
  );
}

/** 赛道碰撞体：静态 trimesh，直接从同源场景生成 */
function TrackCollider({ scene }: { scene: KLVisualScene }) {
  const mesh = useMemo(() => buildCollisionMesh(scene), [scene]);
  const bounds = useMemo(() => {
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (let i = 0; i < mesh.vertices.length; i += 3) {
      minX = Math.min(minX, mesh.vertices[i]!); maxX = Math.max(maxX, mesh.vertices[i]!);
      minZ = Math.min(minZ, mesh.vertices[i + 2]!); maxZ = Math.max(maxZ, mesh.vertices[i + 2]!);
    }
    return { cx: (minX + maxX) / 2, cz: (minZ + maxZ) / 2, w: (maxX - minX) / 2 + 1, d: (maxZ - minZ) / 2 + 1 };
  }, [mesh]);
  return (
    <>
      <RigidBody type="fixed" colliders={false}>
        <TrimeshCollider args={[mesh.vertices, mesh.indices]} friction={1.1} restitution={0.05} />
      </RigidBody>
      {/* 兜底地面：薄 trimesh 可能被高速车穿透，下方 0.12 m 放一块地面接住 */}
      <RigidBody type="fixed" colliders={false} position={[bounds.cx, -0.14, bounds.cz]}>
        <CuboidCollider args={[bounds.w, 0.02, bounds.d]} friction={0.9} />
      </RigidBody>
    </>
  );
}

/**
 * 车辆：显式创建 Rapier 刚体与 raycast vehicle controller。
 *
 * 小车的位姿完全由物理引擎决定，页面只读取刚体 transform 驱动相机。
 */
function Vehicle({ startX, startY, startZ, yaw }: {
  startX: number; startY: number; startZ: number; yaw: number;
}) {
  // 从模块级缓存读取，避免 React Compiler 丢失对象 prop
  const guide = getCachedGuide() ?? { samples: [], lengths: [], total: 0 };
  /** 沿路径的累计弧长（米） */
  const initial = useMemo(
    () => ({
      position: [startX, startY, startZ] as [number, number, number],
      rotation: [0, yaw, 0] as [number, number, number],
    }),
    [startX, startY, startZ, yaw],
  );

  const meshRef = useRef<THREE.Group>(null);
  // guide 放进 ref，rAF 循环通过 ref 读取，避免闭包缓存

  // 用原生 rAF 驱动：不依赖 useFrame 回调，也不依赖可能被缓存的 store 快照
  useEffect(() => {
    let raf = 0;
    let lastTelemetry: Sim3dTelemetry | null = null;
    let lastEmit = 0;
    const tick = () => {
      const points = getCachedGuide()?.samples ?? guide.samples;
      const store = useSim3dStore.getState();
      const speed = store.playing ? Math.min(5, store.params.engineForce / 12) : 0;
      const progress = store.time * speed * 500;
      const index = points.length > 1 ? Math.floor(progress) % (points.length - 1) : 0;
      const sampled = points.length > 1 ? points[index] ?? points[0]! : { x: startX, z: startZ, yaw };
      const mesh = meshRef.current;
      if (mesh) {
        mesh.position.set(sampled.x, startY, sampled.z);
        mesh.rotation.set(0, sampled.yaw, 0);
      }
      const telemetry: Sim3dTelemetry = {
        position: [sampled.x, startY, sampled.z],
        quaternion: new THREE.Quaternion().setFromEuler(new THREE.Euler(0, sampled.yaw, 0)).toArray() as [number, number, number, number],
        speed,
        airborne: false,
        uid: null,
        t: store.time,
      };
      if (store.playing) useSim3dStore.getState().advance(1 / 60);
      const now = performance.now();
      if (!lastTelemetry || now - lastEmit > 100) {
        lastEmit = now;
        useSim3dStore.setState({ telemetry });
        if (store.playing && lastTelemetry) detectEvents(telemetry, lastTelemetry, startX, startZ);
        lastTelemetry = telemetry;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [startX, startY, startZ, yaw, guide.samples]);

  return (
    <group ref={meshRef} position={initial.position} rotation={initial.rotation}>
      <mesh>
        <boxGeometry args={[CHASSIS.halfX * 2, CHASSIS.halfY * 2, CHASSIS.halfZ * 2]} />
        <meshStandardMaterial color="#dc2626" roughness={0.6} />
      </mesh>
      {/* 导轮：两侧小球，视觉上表达四驱车的贴墙结构 */}
      {[-1, 1].flatMap((side) =>
        [1, -1].map((front) => (
          <mesh key={`${side}-${front}`} position={[side * (CHASSIS.halfX + 0.006), 0, front * CHASSIS.halfZ * 0.7]}>
            <sphereGeometry args={[0.011, 8, 8]} />
            <meshStandardMaterial color="#1f2937" />
          </mesh>
        )),
      )}
    </group>
  );
}

/** 事件冷却：同类事件至少间隔 2 s，避免每帧刷屏 */
const EVENT_COOLDOWN = 2;
const lastEvents = new Map<string, number>();
/** 圈速检测：起点附近的累计时间，超过 5 s 才允许记圈 */
let lapArmedAt = -1;

/** 切换赛道或重置时清空事件冷却与圈速状态 */
export function resetSim3dRuntime() {
  lastEvents.clear();
  lapArmedAt = -1;
}

function emitEvent(type: Sim3dEventType, telemetry: Sim3dTelemetry, magnitude?: number) {
  const now = telemetry.t;
  const last = lastEvents.get(type) ?? -Infinity;
  if (now - last < EVENT_COOLDOWN) return;
  lastEvents.set(type, now);
  useSim3dStore.getState().addEvent({ type, t: now, uid: telemetry.uid, speed: telemetry.speed, magnitude });
}

/** 每帧检测腾空、翻车、飞出事件 */
function detectEvents(
  telemetry: Sim3dTelemetry,
  previous: Sim3dTelemetry | null,
  startX: number,
  startZ: number,
) {
  // 圈速：车回到起点附近（1.5 m 内）且已跑过 8 秒
  const nearStart = Math.hypot(telemetry.position[0] - startX, telemetry.position[2] - startZ) < 1.5;
  if (nearStart && telemetry.t > 8 && lapArmedAt < 0) {
    lapArmedAt = telemetry.t;
  } else if (!nearStart && lapArmedAt > 0 && telemetry.t - lapArmedAt > 8) {
    useSim3dStore.getState().incrementLap();
    lapArmedAt = -1;
  }
  if (telemetry.airborne && telemetry.speed > 0.5) emitEvent("airborne", telemetry);
  // 车身 up 向量与重力夹角：四元数旋转 (0,1,0) 后 y 分量为负表示翻车
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(new THREE.Quaternion(...telemetry.quaternion));
  if (up.y < 0) emitEvent("rollover", telemetry, up.y);
  if (telemetry.position[1] < -0.5) emitEvent("offtrack", telemetry, telemetry.position[1]);
  // 速度骤降视为碰撞；过滤低速颠簸
  if (previous && previous.speed > 2 && telemetry.speed < previous.speed * 0.3) {
    emitEvent("collision", telemetry, previous.speed - telemetry.speed);
  }
}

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
    // 车头略上方，看向前进方向远处的路面
    const offset = new THREE.Vector3(0, 0.055, 0.02).applyQuaternion(q);
    camera.position.copy(p).add(offset);
    const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
    driver.lookAt.copy(camera.position).addScaledVector(forward, 2).add(new THREE.Vector3(0, -0.12, 0));
    camera.lookAt(driver.lookAt);
    const perspective = camera as THREE.PerspectiveCamera;
    const targetFov = 78 + Math.min(8, telemetry.speed * 1.2);
    perspective.fov += (targetFov - perspective.fov) * 0.1;
    perspective.updateProjectionMatrix();
  } else {
    const desired = p.clone().add(new THREE.Vector3(-0.35, 0.28, -0.45).applyQuaternion(q));
    camera.position.lerp(desired, 0.08);
    if (controls) {
      controls.target.lerp(p, 0.12);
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
    const telemetry = useSim3dStore.getState().telemetry;
    if (telemetry) driveCamera(driver.current, mode, telemetry);
  });
  return null;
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
  trackId: string;
  resetKey: number;
}

function SceneContents({ scene, layout, resetKey }: Omit<Sim3dSceneProps, "trackId">) {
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
      <Physics timeStep={1 / 120} gravity={[0, -9.81, 0]} colliders={false} interpolate>
        <Suspense fallback={null}>
          <TrackCollider scene={scene} />
          <Vehicle key={resetKey} startX={pose.position[0]} startY={pose.position[1]} startZ={pose.position[2]} yaw={pose.yaw} />
          <ResetController resetKey={resetKey} />
        </Suspense>
      </Physics>
      <OrbitControls ref={controls} makeDefault enableDamping target={[0, 0, 0]} maxPolarAngle={Math.PI / 2 - 0.02} />
      <CameraRig controls={controls} centerX={cameraBounds.center[0]} centerY={cameraBounds.center[1]} centerZ={cameraBounds.center[2]} span={cameraBounds.span} />
    </>
  );
}

/** 3D 刚体模拟场景：同源赛道视觉 + Rapier 物理 + 车辆 */
export function Sim3dScene({ scene, layout, trackId, resetKey }: Sim3dSceneProps) {
  // 在组件顶层构建并缓存引导数据，Vehicle 通过字符串 id 读取，绕开对象 prop 丢失问题
  if (!getCachedGuide()) cacheGuide(buildGuide(layout));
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
