import * as THREE from "three";

const BODY_COLOR = "#d92b21";
const ACCENT_COLOR = "#f8fafc";
const WHEEL_COLOR = "#151515";
const ROLLER_COLOR = "#eab308";

function Wheel({ side, front }: { side: number; front: number }) {
  return (
    <group position={[side * 0.082, -0.014, front * 0.086]} rotation={[0, 0, Math.PI / 2]}>
      <mesh castShadow>
        <cylinderGeometry args={[0.026, 0.026, 0.022, 16]} />
        <meshStandardMaterial color={WHEEL_COLOR} roughness={0.85} />
      </mesh>
      <mesh position={[0, side * 0.012, 0]}>
        <cylinderGeometry args={[0.012, 0.012, 0.001, 12]} />
        <meshStandardMaterial color="#9ca3af" metalness={0.5} roughness={0.35} />
      </mesh>
    </group>
  );
}

function Roller({ side, front }: { side: number; front: number }) {
  return (
    <mesh position={[side * 0.072, 0.004, front * 0.105]} rotation={[Math.PI / 2, 0, 0]} castShadow>
      <cylinderGeometry args={[0.012, 0.012, 0.02, 12]} />
      <meshStandardMaterial color={ROLLER_COLOR} roughness={0.5} />
    </mesh>
  );
}

/** Compact mini-4WD style car used by both simulator renderers. */
export function MiniCarModel() {
  return (
    <group>
      <mesh castShadow receiveShadow>
        <boxGeometry args={[0.115, 0.032, 0.245]} />
        <meshStandardMaterial color={BODY_COLOR} metalness={0.1} roughness={0.45} />
      </mesh>

      <mesh position={[0, 0.025, 0.005]} castShadow>
        <boxGeometry args={[0.075, 0.026, 0.13]} />
        <meshStandardMaterial color="#b91c1c" roughness={0.4} />
      </mesh>
      <mesh position={[0, 0.04, 0.005]} rotation={[-Math.PI / 2, 0, 0]} castShadow>
        <planeGeometry args={[0.055, 0.1]} />
        <meshStandardMaterial color={ACCENT_COLOR} roughness={0.35} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0, 0.042, 0.005]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.02, 0.055]} />
        <meshBasicMaterial color={BODY_COLOR} side={THREE.DoubleSide} />
      </mesh>

      <mesh position={[0, 0.018, -0.118]} castShadow>
        <boxGeometry args={[0.13, 0.02, 0.012]} />
        <meshStandardMaterial color="#111827" roughness={0.6} />
      </mesh>
      <mesh position={[0, 0.012, 0.12]} castShadow>
        <boxGeometry args={[0.1, 0.012, 0.02]} />
        <meshStandardMaterial color="#facc15" roughness={0.5} />
      </mesh>

      <mesh position={[0, 0.044, -0.02]} castShadow>
        <boxGeometry args={[0.05, 0.002, 0.07]} />
        <meshBasicMaterial color={ACCENT_COLOR} />
      </mesh>

      {[-1, 1].flatMap((side) => [1, -1].map((front) => (
        <Wheel key={`wheel-${side}-${front}`} side={side} front={front} />
      )))}
      {[-1, 1].flatMap((side) => [1, -1].map((front) => (
        <Roller key={`roller-${side}-${front}`} side={side} front={front} />
      )))}
    </group>
  );
}
