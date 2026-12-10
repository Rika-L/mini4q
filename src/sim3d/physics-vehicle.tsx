"use client";

/**
 * 物理贴地车：Rapier kinematic 刚体 + 向下射线查询真实赛道碰撞体。
 *
 * - 赛道是 Rapier TrimeshCollider（真实物理碰撞几何，同源场景三角化）
 * - 每帧从车位置向下 castRay，命中点 = 真实路面高度，车贴在其上
 * - 高度来自物理引擎射线，不来自路径查表 → 横坡/断崖处真实贴地
 * - 速度由纵向动力学积分（马达/阻力/坡度重力），水平引导追踪车道
 * - 车身姿态用车道切线 + 射线法线，横坡处随路面倾斜
 */
import { Suspense, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Physics, RigidBody, TrimeshCollider, useRapier, type RapierRigidBody } from "@react-three/rapier";
import * as THREE from "three";
import { useSim3dStore } from "@/state/sim3d-store";
import type { KLVisualScene } from "@/jiangmen/types";
import { buildCollisionMesh } from "./colliders";
import { sampleCurrentPath, sampleLane, laneTransition } from "./path-cache";
import { orientationFromVectors } from "./orientation";
import { DEFAULT_DYNAMICS, dragCoefficient, stepDynamics, type DynamicsState } from "./dynamics";
import type { Sim3dTelemetry, Sim3dEventType } from "./types";

const CAR_HEIGHT = 0.05;
const RAY_START = 1.0;
const RAY_MAX = 3.0;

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
  const fallbackY = useRef(startY);
  const { world, rapier } = useRapier();

  useFrame((_, rawDelta) => {
    const body = bodyRef.current;
    if (!body) return;
    const delta = Math.min(rawDelta, 0.05);
    const store = useSim3dStore.getState();
    let d = dynamics.current;

    // 坡度：车道路径差分（决定速度能量）
    const here = sampleCurrentPath(d.distance);
    const ahead = sampleCurrentPath(d.distance + 0.15) ?? here;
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

    // 水平位置严格取当前弧长的车道点（保证贴车道中心）
    const current = body.translation();
    // 换道过渡：在 from/to 两条车道间缓动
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

    // 【物理射线】向下查询真实赛道碰撞体，命中点即路面高度与法线
    const rayOrigin = { x, y: current.y + RAY_START, z };
    const ray = new rapier.Ray(rayOrigin, { x: 0, y: -1, z: 0 });
    const hit = world.castRayAndGetNormal(ray, RAY_MAX, true);
    let groundY = here?.y ?? fallbackY.current;
    let normal: [number, number, number] = here?.normal ?? [0, 1, 0];
    if (hit) {
      groundY = rayOrigin.y - hit.timeOfImpact;
      const n = hit.normal ?? { x: 0, y: 1, z: 0 };
      // Rapier 射线法线朝上；若朝下则翻转
      const sign = n.y < 0 ? -1 : 1;
      normal = [n.x * sign, n.y * sign, n.z * sign];
      fallbackY.current = groundY;
    }
    const renderY = groundY + CAR_HEIGHT;
    body.setNextKinematicTranslation({ x, y: renderY, z });

    // 姿态：车道切线 + 射线法线（横坡车身倾斜）
    const forwardPoint = ahead ?? sampleCurrentPath(d.distance + 0.15);
    const targetQuaternion = orientationFromVectors(
      normal,
      forwardPoint && here
        ? [forwardPoint.x - here.x, forwardPoint.y - here.y, forwardPoint.z - here.z]
        : [0, 0, 1],
      yaw,
    );
    const mesh = meshRef.current;
    if (mesh) {
      mesh.quaternion.slerp(
        new THREE.Quaternion(targetQuaternion.x, targetQuaternion.y, targetQuaternion.z, targetQuaternion.w),
        0.25,
      );
      body.setNextKinematicRotation({
        x: mesh.quaternion.x, y: mesh.quaternion.y, z: mesh.quaternion.z, w: mesh.quaternion.w,
      });
    }

    const telemetry: Sim3dTelemetry = {
      position: [x, renderY, z],
      quaternion: mesh ? mesh.quaternion.toArray() as [number, number, number, number] : [0, yaw, 0, 1],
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

    if (typeof window !== "undefined") {
      const distances: number[] = [];
      for (let lane = 0; lane < 5; lane++) {
        const lp = sampleLane(lane, d.distance);
        distances.push(lp ? Math.hypot(x - lp.x, z - lp.z) : 99);
      }
      (window as unknown as Record<string, unknown>).__sim3dE2E = {
        lane: store.lane, x, y: renderY, z,
        distances, progress: d.distance, speed: d.speed,
        airborne: !hit, uid: here?.uid, t: store.time,
        hit: !!hit,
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
