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
import { sampleCurrentPath, sampleLane, laneTransition, livePose } from "./path-cache";
import { DEFAULT_DYNAMICS, dragCoefficient, stepDynamics, type DynamicsState } from "./dynamics";
import { VehiclePose } from "./vehicle-pose";
import { smoothGroundHeight } from "./ground-height";
import type { Sim3dTelemetry, Sim3dEventType } from "./types";

const CAR_HEIGHT = 0.05;
// 射线起点贴近当前车道层：高拱桥赛道有多层路面，从高处发射会先撞到上层拱桥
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
  const missSeconds = useRef(0);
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
    // 前视 0.15m：过大会在网格赛道直线段跨过拐角，导致车头提前转、持续侧偏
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
      // 记录当前插值位置，供连切换道作为新起点
      laneTransition.x = x;
      laneTransition.z = z;
      if (laneTransition.t >= 1) laneTransition.active = false;
    } else if (here) {
      x = here.x;
      z = here.z;
    }
    if (store.playing) useSim3dStore.getState().advance(delta);

    // 【射线贴地】只信真实碰撞几何：命中用命中高度，miss 保持上次高度
    // 射线起点锚定车道剖面高度（而非上一次命中高度），避免高拱桥/断崖处起点过高打不到路面
    const rayOrigin = { x, y: (here?.y ?? current.y) + RAY_START, z };
    // 边缘车道/接缝处正下方可能没有 road 面：中心 + 四个偏移点重试
    let hit = world.castRay(new rapier.Ray(rayOrigin, { x: 0, y: -1, z: 0 }), RAY_MAX, true);
    if (!hit) {
      const offsets: Array<[number, number]> = [[0.08, 0], [-0.08, 0], [0, 0.08], [0, -0.08], [0.15, 0], [-0.15, 0]];
      for (const [ox, oz] of offsets) {
        const probe = new rapier.Ray({ x: x + ox, y: rayOrigin.y, z: z + oz }, { x: 0, y: -1, z: 0 });
        const candidate = world.castRay(probe, RAY_MAX, true);
        if (candidate) {
          const candidateY = rayOrigin.y - candidate.timeOfImpact;
          // 偏移命中必须接近当前路径高度（0.5m 内），否则是邻道/拱桥另一层，拒绝
          if (Math.abs(candidateY - (here?.y ?? candidateY)) < 0.4) { hit = candidate; break; }
        }
      }
    }
    // 射线 miss 不等于腾空：here 剖面兜底时车仍贴路。只有长时间 miss 才算离地。
    missSeconds.current = hit ? 0 : missSeconds.current + delta;
    const previousY = prevGroundY.current ?? (here?.y ?? startY);
    // 命中用射线高度；miss 保持上一次成功高度（不外推到核心 path.y——
    // 它与可见路面在多层拱桥处最大差 0.54m，会让车高漂到错误层）
    const rawGroundY = hit ? rayOrigin.y - hit.timeOfImpact : previousY;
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
    // 硬保护：车头绝不允许朝后。若世界姿态与最近位移夹角>90°，直接用位移方向重建姿态。
    let finalQ = q;
    const measured = { x: x - lastPos.current.x, z: z - lastPos.current.z };
    if (Math.hypot(measured.x, measured.z) > 1e-4) {
      const carF = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
      const len = Math.hypot(measured.x, measured.z);
      if ((carF.x * measured.x + carF.z * measured.z) / len < -0.1) {
        finalQ = pose.current.resetToward(measured.x / len, measured.z / len);
      }
    }
    body.setNextKinematicRotation({ x: finalQ.x, y: finalQ.y, z: finalQ.z, w: finalQ.w });
    if (meshRef.current) meshRef.current.quaternion.identity();
    lastPos.current = { x, y: renderY, z };

    // 每帧实时位姿：相机直读，绕开 store 100ms 节流
    livePose.x = x; livePose.y = renderY; livePose.z = z;
    livePose.qx = q.x; livePose.qy = q.y; livePose.qz = q.z; livePose.qw = q.w;
    livePose.speed = d.speed; livePose.ready = true;

    const telemetry: Sim3dTelemetry = {
      position: [x, renderY, z],
      quaternion: [finalQ.x, finalQ.y, finalQ.z, finalQ.w],
      speed: d.speed,
      airborne: missSeconds.current > 0.3,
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
      const carForward = new THREE.Vector3(0, 0, 1).applyQuaternion(finalQ);
      (window as unknown as Record<string, unknown>).__sim3dE2E = {
        lane: store.lane, x, y: renderY, z,
        distances, progress: d.distance, speed: d.speed,
        airborne: missSeconds.current > 0.3, uid: here?.uid, t: store.time, hit: !!hit,
        quaternion: [finalQ.x, finalQ.y, finalQ.z, finalQ.w],
        forward: [carForward.x, carForward.y, carForward.z],
                rayOriginY: rayOrigin.y, hereY: here?.y, rawGroundY, prevGroundY: prevGroundY.current,
                hitToi: hit ? +(rayOrigin.y - (rayOrigin.y - hit.timeOfImpact)).toFixed(3) : null,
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
