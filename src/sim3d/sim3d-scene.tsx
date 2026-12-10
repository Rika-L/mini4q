"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import { Physics, RigidBody, TrimeshCollider, CuboidCollider, BallCollider, useRapier, useBeforePhysicsStep } from "@react-three/rapier";
import { Suspense, useEffect, useMemo, useRef, type ElementRef } from "react";
import * as THREE from "three";
import type { RapierRigidBody, RapierContext } from "@react-three/rapier";

/** 车辆控制器类型从实际使用的 world 推导，避免 Rapier 版本差异导致类型冲突 */
type VehicleController = ReturnType<RapierContext["world"]["createVehicleController"]>;
import type { KLVisualScene } from "@/jiangmen/types";
import { useSim3dStore } from "@/state/sim3d-store";
import type { Sim3dCameraMode, Sim3dEventType, Sim3dTelemetry } from "./types";
import { buildCollisionMesh, startPose } from "./colliders";
import { buildGuide, guideYawAhead, nearestSample, type TrackGuide } from "./guide";
import { VISUAL_SCENE_BACKGROUND } from "@/render3d/visual-scene";
import { buildVisualGeometry, type VisualMeshBuffer } from "@/render3d/visual-geometry";

/**  chassis 半尺寸（米）：迷你四驱车约 9×4×2 cm */
const CHASSIS = { halfX: 0.022, halfY: 0.01, halfZ: 0.045 };
/** 轮子相对底盘的连接点（米）：x 横向、y 向下、z 前后 */
const WHEEL_POINTS: Array<[number, number, number]> = [
  [CHASSIS.halfX, -CHASSIS.halfY, CHASSIS.halfZ * 0.65],
  [-CHASSIS.halfX, -CHASSIS.halfY, CHASSIS.halfZ * 0.65],
  [CHASSIS.halfX, -CHASSIS.halfY, -CHASSIS.halfZ * 0.65],
  [-CHASSIS.halfX, -CHASSIS.halfY, -CHASSIS.halfZ * 0.65],
];
const WHEEL_RADIUS = 0.012;
const SUSPENSION_REST = 0.012;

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
  return (
    <RigidBody type="fixed" colliders={false}>
      <TrimeshCollider args={[mesh.vertices, mesh.indices]} friction={1.1} restitution={0.05} />
    </RigidBody>
  );
}

/**
 * 车辆：显式创建 Rapier 刚体与 raycast vehicle controller。
 *
 * 小车的位姿完全由物理引擎决定，页面只读取刚体 transform 驱动相机。
 */
function Vehicle({ position, yaw, guide }: { position: [number, number, number]; yaw: number; guide: TrackGuide }) {
  const chassisRef = useRef<RapierRigidBody>(null);
  const vehicleRef = useRef<VehicleController | null>(null);
  const { world } = useRapier();
  const params = useSim3dStore.getState().params;
  const initial = useMemo(
    () => ({
      position: position,
      rotation: [0, yaw, 0] as [number, number, number],
    }),
    [position, yaw],
  );

  useEffect(() => {
    const body = chassisRef.current;
    if (!body) return;
    const vehicle = world.createVehicleController(body);
    for (const point of WHEEL_POINTS) {
      vehicle.addWheel(
        { x: point[0], y: point[1], z: point[2] },
        { x: 0, y: -1, z: 0 },
        { x: -1, y: 0, z: 0 },
        SUSPENSION_REST,
        WHEEL_RADIUS,
      );
    }
    for (let i = 0; i < vehicle.numWheels(); i++) {
      vehicle.setWheelSuspensionStiffness(i, params.suspensionStiffness);
      vehicle.setWheelSuspensionCompression(i, 12);
      vehicle.setWheelSuspensionRelaxation(i, 14);
      vehicle.setWheelFrictionSlip(i, params.wheelFriction);
      vehicle.setWheelSteering(i, 0); // 迷你四驱车没有转向系统
    }
    vehicleRef.current = vehicle;
    return () => {
      vehicle.free();
      vehicleRef.current = null;
    };
    // 参数变化不重建控制器，在物理循环里更新
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [world]);

  useBeforePhysicsStep(() => {
    const vehicle = vehicleRef.current;
    const body = chassisRef.current;
    if (!vehicle || !body) return;
    const state = useSim3dStore.getState();
    for (let i = 0; i < vehicle.numWheels(); i++) {
      vehicle.setWheelFrictionSlip(i, state.params.wheelFriction);
      vehicle.setWheelSuspensionStiffness(i, state.params.suspensionStiffness);
    }
    vehicle.updateVehicle(1 / 120);

    // 马达直驱：迷你四驱车没有转向与差速，后轮持续给出目标速度。
    // 用 setLinvel 只接管水平推进，垂直速度仍交给重力与悬挂，碰撞由 Rapier 求解。
    const rotation = body.rotation();
    const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(
      new THREE.Quaternion(rotation.x, rotation.y, rotation.z, rotation.w),
    );
    const velocity = body.linvel();
    // 用垂直速度判断是否在路面：下落/静止时给动力，真正腾空上升时不给
    const grounded = velocity.y < 1.5;
    const targetSpeed = state.playing && grounded ? Math.min(6, state.params.engineForce / 12) : 0;
    const currentForwardSpeed = velocity.x * forward.x + velocity.z * forward.z;
    // 逼近目标速度，保留侧向速度让碰撞能把车推离墙面
    const blend = state.playing ? 0.08 : 0.15;
    const nextForward = currentForwardSpeed + (targetSpeed - currentForwardSpeed) * blend;
    const lateralX = velocity.x - currentForwardSpeed * forward.x;
    const lateralZ = velocity.z - currentForwardSpeed * forward.z;
    body.setLinvel(
      {
        x: forward.x * nextForward + lateralX,
        y: velocity.y,
        z: forward.z * nextForward + lateralZ,
      },
      true,
    );

    // 导轮导向：用车前方一段车道线的朝向修正车身角速度。
    // 只做温和修正，碰撞仍能把车推离赛道（飞出事件照常发生）。
    if (state.playing && nextForward > 0.5) {
      const translation = body.translation();
      const index = nearestSample(guide, translation.x, translation.z);
      const targetYaw = guideYawAhead(guide, index);
      const rotationY = Math.atan2(2 * (rotation.w * rotation.y + rotation.x * rotation.z), 1 - 2 * (rotation.y ** 2 + rotation.z ** 2));
      let diff = targetYaw - rotationY;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      body.setAngvel({ x: 0, y: Math.max(-2.5, Math.min(2.5, diff * 6)), z: 0 }, true);
    }
  });

  useFrame(() => {
    const body = chassisRef.current;
    if (!body) return;
    const t = body.translation();
    const r = body.rotation();
    const velocity = body.linvel();
    // 速度只取水平分量，避免腾空下落被误算成高速
    const speed = Math.hypot(velocity.x, velocity.z);
    const store = useSim3dStore.getState();
    const telemetry: Sim3dTelemetry = {
      position: [t.x, t.y, t.z],
      quaternion: [r.x, r.y, r.z, r.w],
      speed,
      airborne: velocity.y > 1.5,
      uid: null,
      t: store.time,
    };
    const previous = store.telemetry;
    // 节流：速度变化超过 0.2 m/s 或腾空状态变化才写 store，避免每帧重渲染
    if (!previous || Math.abs(previous.speed - speed) > 0.2 || previous.airborne !== telemetry.airborne) {
      useSim3dStore.setState({ telemetry });
    }
    if (store.playing) {
      useSim3dStore.getState().advance(1 / 60);
      detectEvents(body, vehicleRef.current, telemetry, previous, guide);
    }
  });

  return (
    <RigidBody
      ref={chassisRef}
      colliders={false}
      position={initial.position}
      rotation={initial.rotation}
      ccd
      linearDamping={0.12}
      angularDamping={0.35}
      mass={params.massG / 1000}
    >
      <CuboidCollider args={[CHASSIS.halfX, CHASSIS.halfY, CHASSIS.halfZ]} friction={0.4} restitution={0.05} />
      {/* 导轮：两侧小球，与墙真实接触、自然导向 */}
      {[-1, 1].flatMap((side) =>
        [1, -1].map((front) => (
          <BallCollider
            key={`${side}-${front}`}
            args={[params.rollerRadiusCm / 100]}
            position={[side * (CHASSIS.halfX + 0.006), 0.002, front * CHASSIS.halfZ * 0.7]}
            friction={params.rollerFriction}
            restitution={0.02}
          />
        )),
      )}
      <mesh>
        <boxGeometry args={[CHASSIS.halfX * 2, CHASSIS.halfY * 2, CHASSIS.halfZ * 2]} />
        <meshStandardMaterial color="#dc2626" roughness={0.6} />
      </mesh>
    </RigidBody>
  );
}

/** 事件冷却：同类事件至少间隔 0.8 s，避免每帧刷屏 */
const EVENT_COOLDOWN = 0.8;
const lastEvents = new Map<string, number>();
/** 圈速检测：起点附近的累计时间，超过 5 s 才允许记圈 */
let lapArmedAt = -1;

function emitEvent(type: Sim3dEventType, telemetry: Sim3dTelemetry, magnitude?: number) {
  const now = telemetry.t;
  const last = lastEvents.get(type) ?? -Infinity;
  if (now - last < EVENT_COOLDOWN) return;
  lastEvents.set(type, now);
  useSim3dStore.getState().addEvent({ type, t: now, uid: telemetry.uid, speed: telemetry.speed, magnitude });
}

/** 每帧检测腾空、翻车、飞出事件 */
function detectEvents(
  body: RapierRigidBody,
  vehicle: VehicleController | null,
  telemetry: Sim3dTelemetry,
  previous: Sim3dTelemetry | null,
  guide: TrackGuide,
) {
  // 圈速：经过起点（最近点为索引 0 附近）且已跑过一段时间
  const index = nearestSample(guide, telemetry.position[0], telemetry.position[2]);
  if (index < 2 && telemetry.t > 5 && lapArmedAt < 0) {
    lapArmedAt = telemetry.t;
  } else if (index > guide.samples.length / 4 && lapArmedAt > 0 && telemetry.t - lapArmedAt > 5) {
    useSim3dStore.getState().incrementLap();
    lapArmedAt = -1;
  }
  void vehicle;
  if (telemetry.airborne && telemetry.speed > 0.5) emitEvent("airborne", telemetry);
  // 车身 up 向量与重力夹角：四元数旋转 (0,1,0) 后 y 分量为负表示翻车
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(new THREE.Quaternion(...telemetry.quaternion));
  if (up.y < 0) emitEvent("rollover", telemetry, up.y);
  if (telemetry.position[1] < -0.5) emitEvent("offtrack", telemetry, telemetry.position[1]);
  // 速度骤降视为碰撞
  if (previous && previous.speed > 1 && telemetry.speed < previous.speed * 0.4) {
    emitEvent("collision", telemetry, previous.speed - telemetry.speed);
  }
  void body;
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

/** 无需保存快照时，直接重置物理世界即可重开 */
function ResetController({ resetKey }: { resetKey: number }) {
  const { world, setWorld, rapier } = useRapier();
  useEffect(() => {
    if (resetKey === 0) return;
    // 重置通过页面重新挂载 Physics 完成，这里只标记
    void world; void setWorld; void rapier;
  }, [resetKey, world, setWorld, rapier]);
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
  const guide = useMemo(() => buildGuide(layout), [layout]);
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
          <Vehicle key={resetKey} position={pose.position} yaw={pose.yaw} guide={guide} />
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
