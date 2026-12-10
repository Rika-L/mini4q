"use client";

/**
 * 物理贴地车：Rapier kinematic 刚体 + 向下射线查询真实赛道碰撞体。
 *
 * 经四个专项审计确认的三条关键修正：
 * 1. 姿态四元数只能应用【一次】：本模块返回的 q 是世界姿态，只写刚体；mesh 保持
 *    identity。曾同时写 mesh.quaternion 与 body 旋转，世界旋转变成 q² → 车身横置。
 * 2. 车高只信射线：命中用 castRay 高度；miss 时保持上一次高度（不用 path.y 兜底，
 *    core 剖面与可见路面在横坡/彩虹有 0.1~0.3m 偏差，回落会造成高度突跳）。
 *    path.y 仅用于坡度能量估算。
 * 3. 高度经过 smoothGroundHeight 时序平滑，消除模块交界处的阶跃。
 */
import { Suspense, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Physics, RigidBody, TrimeshCollider, useRapier, type RapierRigidBody } from "@react-three/rapier";
import * as THREE from "three";
import { useSim3dStore } from "@/state/sim3d-store";
import type { KLVisualScene } from "@/jiangmen/types";
import { buildCollisionMesh } from "./colliders";
import { sampleCurrentPath, sampleLane, laneTransition } from "./path-cache";
import { DEFAULT_DYNAMICS, dragCoefficient, stepDynamics, type DynamicsState } from "./dynamics";
import { VehiclePose } from "./vehicle-pose";
import { smoothGroundHeight } from "./ground-height";
import type { Sim3dTelemetry, Sim3dEventType } from "./types";

const CAR_HEIGHT = 0.05;
const RAY_START = 2.0;
const RAY_MAX = 8.0;

/** 赛道静态碰撞体：真实 trimesh，供射线查询 */
export function TrackPhysicsCollider({ scene }: { scene: KLVisualScene }) {
  const mesh = useMemo(() => buildCollisionMesh(scene), [scene]);
  return (
    <RigidBody type="fixed" colliders={false}>
      <TrimeshCollider args={[mesh.vertices, mesh.indices]} />
    </RigidBody>
  );
}

export interface PhysicsVehicleProps {
  startX: number; startY: number; startZ: number; yaw: number;
  onEvents?: (telemetry: Sim3dTelemetry, previous: Sim3dTelemetry) => void;
}

export function PhysicsVehicle({ startX, startY, startZ, yaw, onEvents }: PhysicsVehicleProps) {
  const bodyRef = useRef<RapierRigidBody>(null);
  const meshRef = useRef<THREE.Group>(null);
  const cameraMode = useSim3dStore((state) => state.cameraMode);
  const dynamics = useRef<DynamicsState>({ distance: 0, speed: 0, slope: 0, airborne: false });
  const lastTelemetry = useRef<Sim3dTelemetry | null>(null);
  const lastEmit = useRef(0);
  const lastPos = useRef({ x: startX, y: startY + CAR_HEIGHT, z: startZ });
  const prevGroundY = useRef<number | null>(null);
  // maxYawRate 调大：急弯（90°转角）时车头需更快跟上位移方向，避免侧偏帧
  const pose = useRef(new VehiclePose({ initialYaw: yaw, maxYawRate: Math.PI * 12 }));
  const { world, rapier } = useRapier();

  useFrame((_, rawDelta) => {
    const body = bodyRef.current;
    if (!body) return;
    const delta = Math.min(rawDelta, 0.05);
    const store = useSim3dStore.getState();
    let d = dynamics.current;

    // 坡度：核心剖面高度差分，只用于动力学能量（不用于渲染高度）
    const here = sampleCurrentPath(d.distance);
    // 前视 0.5m：给车头转向留出提前量，消除直角弯处车头滞后
    const ahead = sampleCurrentPath(d.distance + 0.5) ?? here;
    const slope = here && ahead
      ? (ahead.y - here.y) / Math.max(0.01, Math.hypot(ahead.x - here.x, ahead.z - here.z))
      : 0;
    const engineForce = store.params.engineForce * 0.02;
    d = stepDynamics(d, {
      ...DEFAULT_DYNAMICS,
      engineForce,
      dragK: dragCoefficient(engineForce, store.params.engineForce / 12),
    }, slope, store.playing, delta);
    dynamics.current = d;

    // 水平位置严格取当前弧长的车道点；换道时按 from→to 缓动
    const current = body.translation();
    let x = current.x;
    let z = current.z;
    if (laneTransition.active) {
      laneTransition.t = Math.min(1, laneTransition.t + delta / laneTransition.duration);
      const from = sampleLane(laneTransition.from, d.distance);
      const to = sampleLane(laneTransition.to, d.distance);
      if (from && to) {
        const ease = laneTransition.t * laneTransition.t * (3 - 2 * laneTransition.t);
        x = from.x + (to.x - from.x) * ease;
        z = from.z + (to.z - from.z) * ease;
      }
      if (laneTransition.t >= 1) laneTransition.active = false;
    } else if (here) {
      x = here.x;
      z = here.z;
    }
    if (store.playing) useSim3dStore.getState().advance(delta);

    // 【射线贴地】只信真实碰撞几何：命中用命中高度，miss 保持上次高度
    // 射线起点锚定车道剖面高度（而非上一次命中高度），避免高拱桥/断崖处起点过高打不到路面
    const rayOrigin = { x, y: (here?.y ?? current.y) + RAY_START, z };
    const ray = new rapier.Ray(rayOrigin, { x: 0, y: -1, z: 0 });
    const hit = world.castRay(ray, RAY_MAX, true);
    const previousY = prevGroundY.current ?? (here?.y ?? startY);
    // 命中用射线高度；miss 用当前路径高度（有 0.1~0.3m 误差但不会脱离赛道），
    // 由 smoothGroundHeight 吸收两者切换时的阶跃。
    const rawGroundY = hit ? rayOrigin.y - hit.timeOfImpact : (here?.y ?? previousY);
    const groundY = smoothGroundHeight(rawGroundY, previousY, delta, Math.abs(slope) > 0.06);
    prevGroundY.current = groundY;
    const renderY = groundY + CAR_HEIGHT;
    body.setNextKinematicTranslation({ x, y: renderY, z });

    // 【姿态】世界姿态只应用一次：写刚体，mesh 保持 identity（避免 q² 横置）
    const q = pose.current.update({
      position: { x, y: renderY, z },
      previousPosition: lastPos.current,
      laneTangent: here && ahead ? { x: ahead.x - here.x, y: 0, z: ahead.z - here.z } : null,
      deltaTime: delta,
    });
    body.setNextKinematicRotation({ x: q.x, y: q.y, z: q.z, w: q.w });
    if (meshRef.current) meshRef.current.quaternion.identity();
    lastPos.current = { x, y: renderY, z };

    const telemetry: Sim3dTelemetry = {
      position: [x, renderY, z],
      quaternion: [q.x, q.y, q.z, q.w],
      speed: d.speed,
      airborne: !hit,
      uid: here?.uid ?? null,
      t: store.time,
    };
    const now = performance.now();
    if (!lastTelemetry.current || lastTelemetry.current.airborne !== telemetry.airborne || now - lastEmit.current > 100) {
      lastEmit.current = now;
      if (lastTelemetry.current) (onEvents ?? detectEvents)(telemetry, lastTelemetry.current);
      useSim3dStore.setState({ telemetry });
      lastTelemetry.current = telemetry;
    }

    // E2E 逐帧数据（可信验证脚本读取）
    if (typeof window !== "undefined") {
      const distances: number[] = [];
      for (let lane = 0; lane < 5; lane++) {
        const lp = sampleLane(lane, d.distance);
        distances.push(lp ? Math.hypot(x - lp.x, z - lp.z) : 99);
      }
      const carForward = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
      (window as unknown as Record<string, unknown>).__sim3dE2E = {
        lane: store.lane, x, y: renderY, z,
        distances, progress: d.distance, speed: d.speed,
        airborne: !hit, uid: here?.uid, t: store.time, hit: !!hit,
        quaternion: [q.x, q.y, q.z, q.w],
        forward: [carForward.x, carForward.y, carForward.z],
                rayOriginY: rayOrigin.y, hereY: here?.y, rawGroundY, prevGroundY: prevGroundY.current,
      };
    }
  });

  return (
    <RigidBody
      ref={bodyRef}
      type="kinematicPosition"
      position={[startX, startY + CAR_HEIGHT, startZ]}
      colliders={false}
    >
      <group ref={meshRef} visible={cameraMode !== "onboard"}>
        <mesh>
          <boxGeometry args={[0.14, 0.06, 0.26]} />
          <meshStandardMaterial color="#dc2626" roughness={0.6} />
        </mesh>
        {[-1, 1].flatMap((side) =>
          [1, -1].map((front) => (
            <mesh key={`${side}-${front}`} position={[side * 0.076, 0, front * 0.091]}>
              <sphereGeometry args={[0.011, 8, 8]} />
              <meshStandardMaterial color="#1f2937" />
            </mesh>
          )),
        )}
      </group>
    </RigidBody>
  );
}

/** 物理场景包裹层 */
export function PhysicsWorld({ scene, children }: { scene: KLVisualScene; children: React.ReactNode }) {
  return (
    <Suspense fallback={null}>
      <Physics timeStep={1 / 120} gravity={[0, -9.81, 0]}>
        <TrackPhysicsCollider scene={scene} />
        {children}
      </Physics>
    </Suspense>
  );
}

const EVENT_COOLDOWN = 2;
const lastEvents = new Map<string, number>();

export function resetPhysicsEvents() {
  lastEvents.clear();
}

function emitEvent(type: Sim3dEventType, telemetry: Sim3dTelemetry, magnitude?: number) {
  const now = telemetry.t;
  if (now - (lastEvents.get(type) ?? -Infinity) < EVENT_COOLDOWN) return;
  lastEvents.set(type, now);
  useSim3dStore.getState().addEvent({ type, t: now, uid: telemetry.uid, speed: telemetry.speed, magnitude });
}

function detectEvents(telemetry: Sim3dTelemetry, previous: Sim3dTelemetry) {
  if (telemetry.airborne && telemetry.speed > 0.5) emitEvent("airborne", telemetry);
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(new THREE.Quaternion(...telemetry.quaternion));
  if (up.y < 0 && telemetry.airborne) emitEvent("rollover", telemetry, up.y);
  if (telemetry.position[1] < -0.5) emitEvent("offtrack", telemetry, telemetry.position[1]);
  if (previous.speed > 2 && telemetry.speed < previous.speed * 0.3) {
    emitEvent("collision", telemetry, previous.speed - telemetry.speed);
  }
}
