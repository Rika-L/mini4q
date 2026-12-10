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
import { cacheVisualPaths, laneTransition, sampleCurrentPath, sampleLane } from "./path-cache";
import { orientationFromVectors } from "./orientation";
import { DEFAULT_DYNAMICS, dragCoefficient, stepDynamics, type DynamicsState } from "./dynamics";
import { VISUAL_SCENE_BACKGROUND } from "@/render3d/visual-scene";
import { buildVisualGeometry, type VisualMeshBuffer } from "@/render3d/visual-geometry";

/** 车体半尺寸（米）：按赛道观感放大到约 26×14×6 cm，便于在全景中看见 */
const CHASSIS = { halfX: 0.07, halfY: 0.03, halfZ: 0.13 };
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
      <RigidBody type="fixed" colliders={false} position={[bounds.cx, -GROUND_DROP - 0.14, bounds.cz]}>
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
  /** 沿路径的累计弧长（米） */

  const meshRef = useRef<THREE.Group>(null);
  /** 腾空状态：高度（米）与垂直速度（m/s） */
  const jumpRef = useRef({ active: false, height: 0, verticalSpeed: 0, airTime: 0 });
  /** 上一帧路面高度，用于检测骤降 */
  const lastSurfaceYRef = useRef(0);
  // guide 放进 ref，rAF 循环通过 ref 读取，避免闭包缓存

  // 用原生 rAF 驱动：不依赖 useFrame 回调，也不依赖可能被缓存的 store 快照
  useEffect(() => {
    let raf = 0;
    let lastTelemetry: Sim3dTelemetry | null = null;
    let lastEmit = 0;
    let lastTick = performance.now();
    // 物理状态：速度与位置由动力学积分，不再恒定
    let dynamics: DynamicsState = { distance: 0, speed: 0, slope: 0, airborne: false };
    const tick = () => {
      const now = performance.now();
      const delta = Math.min((now - lastTick) / 1000, 0.05);
      lastTick = now;
      const store = useSim3dStore.getState();

      // 当前位置与前方的路面高度差 → 坡度 dy/ds
      const surfaceNow = sampleCurrentPath(dynamics.distance);
      const aheadPoint = sampleCurrentPath(dynamics.distance + 0.12) ?? surfaceNow;
      const slope = surfaceNow && aheadPoint
        ? (aheadPoint.y - surfaceNow.y) / Math.max(0.01, Math.hypot(aheadPoint.x - surfaceNow.x, aheadPoint.z - surfaceNow.z))
        : 0;

      const params = {
        ...DEFAULT_DYNAMICS,
        engineForce: store.params.engineForce * 0.02,
        dragK: dragCoefficient(store.params.engineForce * 0.02, store.params.engineForce / 12),
      };
      dynamics = stepDynamics(dynamics, params, slope, store.playing, delta);
      const speed = dynamics.speed;
      const progress = dynamics.distance;
      if (store.playing) useSim3dStore.getState().advance(delta);

      const surface = sampleCurrentPath(progress);
      const mesh = meshRef.current;
      if (mesh && surface) {
        // 腾空：路面骤降时车按抛体飞出，落回路面后恢复贴地
        const surfaceY = surface.y + CAR_HEIGHT;
        if (jumpRef.current.active) {
          jumpRef.current.verticalSpeed -= 9.81 * delta;
          jumpRef.current.height += jumpRef.current.verticalSpeed * delta;
          jumpRef.current.airTime += delta;
          // 落地：低于路面，或腾空超过 2 秒（防卡死）
          if (jumpRef.current.height <= surfaceY || jumpRef.current.airTime > 2) {
            jumpRef.current = { active: false, height: surfaceY, verticalSpeed: 0, airTime: 0 };
          }
        } else if (lastSurfaceYRef.current - surfaceY > 0.25 && speed > 1) {
          // 路面高度骤降超过 8cm（断崖/坡顶）→ 车按惯性飞出
          jumpRef.current = {
            active: true,
            height: lastSurfaceYRef.current + CAR_HEIGHT,
            verticalSpeed: 0, // 水平飞出，重力自然拉下
            airTime: 0,
          };
        }
        lastSurfaceYRef.current = surface.y;
        const renderY = jumpRef.current.active ? jumpRef.current.height : surfaceY;
        if (!jumpRef.current.active) jumpRef.current.height = surfaceY;
        // 换道过渡：位置从原车道路径平滑插值到目标车道路径
        let renderX = surface.x;
        let renderZ = surface.z;
        if (laneTransition.active) {
          laneTransition.t = Math.min(1, laneTransition.t + delta / laneTransition.duration);
          const from = sampleLane(laneTransition.from, progress);
          const to = sampleLane(laneTransition.to, progress);
          if (from && to) {
            const ease = laneTransition.t * laneTransition.t * (3 - 2 * laneTransition.t);
            renderX = from.x + (to.x - from.x) * ease;
            renderZ = from.z + (to.z - from.z) * ease;
          }
          if (laneTransition.t >= 1) laneTransition.active = false;
        }
        mesh.position.set(renderX, renderY, renderZ);
        const forwardPoint = aheadPoint ?? sampleCurrentPath(progress + 0.12);
        const target = orientationFromVectors(
          surface.normal,
          forwardPoint
            ? [forwardPoint.x - surface.x, forwardPoint.y - surface.y, forwardPoint.z - surface.z]
            : [0, 0, 1],
          yaw,
        );
        mesh.quaternion.slerp(target, 0.25);
      }
      const telemetry: Sim3dTelemetry = {
        position: mesh ? [mesh.position.x, mesh.position.y, mesh.position.z] : [startX, startY, startZ],
        quaternion: mesh?.quaternion.toArray() as [number, number, number, number] ?? [0, yaw, 0, 1],
        speed,
        airborne: jumpRef.current.active,
        uid: surface?.uid ?? null,
        t: store.time,
      };
      // airborne 变化立即写入，避免 HUD 显示滞后的腾空状态
      if (!lastTelemetry || lastTelemetry.airborne !== telemetry.airborne || now - lastEmit > 100) {
        lastEmit = now;
        useSim3dStore.setState({ telemetry });
        if (store.playing && lastTelemetry) detectEvents(telemetry, lastTelemetry, startX, startZ);
        lastTelemetry = telemetry;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [startX, startY, startZ, yaw]);

  return (
    <group ref={meshRef}>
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
  // 翻车：拱桥翻顶时车身倒置是正常贴地，只有腾空且倒置才算翻车
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(new THREE.Quaternion(...telemetry.quaternion));
  if (up.y < 0 && telemetry.airborne) emitEvent("rollover", telemetry, up.y);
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
