import { PHYSICS_PARAM_UI_RANGES, type PhysicsParams } from "@/sim3d/freebody-types";

export interface TuningControl {
  key: keyof PhysicsParams;
  label: string;
  inputLabel: string;
  sliderLabel: string;
  range: readonly [number, number];
  step: number;
  digits: number;
}

/** 调参滑块与数值输入共用配置，避免两处顺序、范围和显示精度漂移。 */
export const TUNING_CONTROLS: readonly TuningControl[] = [
  { key: "maxSpeed", label: "最高车速", inputLabel: "最高车速", sliderLabel: "最高车速", range: [1, 15], step: 0.1, digits: 1 },
  { key: "engineForce", label: "马达力", inputLabel: "马达力", sliderLabel: "马达力", range: [0.1, 8], step: 0.02, digits: 2 },
  { key: "wheelGrip", label: "轮胎抓地", inputLabel: "轮胎抓地", sliderLabel: "轮胎抓地", range: [1, 20], step: 0.5, digits: 1 },
  { key: "lateralGripMu", label: "横向极限", inputLabel: "横向极限", sliderLabel: "横向极限", range: [0.2, 2], step: 0.05, digits: 2 },
  { key: "frictionCircleStrength", label: "摩擦圈强度", inputLabel: "摩擦圈强度", sliderLabel: "摩擦圈强度", range: [0, 1], step: 0.05, digits: 2 },
  { key: "wallAssist", label: "导轮助力", inputLabel: "导轮助力", sliderLabel: "导轮助力", range: [0, 4], step: 0.1, digits: 1 },
  { key: "wallFriction", label: "墙面摩擦", inputLabel: "墙面摩擦", sliderLabel: "墙面摩擦", range: [0, 0.1], step: 0.002, digits: 3 },
  { key: "brakeForce", label: "制动力", inputLabel: "制动力", sliderLabel: "制动力", range: [0.2, 4], step: 0.1, digits: 1 },
];

/** 手动输入的数值必须有限、落在滑块范围内；提交前按显示精度归一。 */
export function parseTuningInput(value: number | string | null | undefined, control: TuningControl): number | null {
  const parsed = typeof value === "number" ? value : typeof value === "string" && value.trim() ? Number(value) : Number.NaN;
  if (!Number.isFinite(parsed)) return null;
  if (!control || typeof control !== "object" || !Array.isArray(control.range) || control.range.length !== 2) return null;
  if (!Number.isFinite(control.digits) || !Number.isInteger(control.digits) || control.digits < 0 || control.digits > 100) return null;
  const [min, max] = control.range;
  if (!Number.isFinite(min) || !Number.isFinite(max) || min > max) return null;
  if (parsed < min || parsed > max) return null;
  const factor = 10 ** control.digits;
  return Math.round(parsed * factor) / factor;
}

for (const control of TUNING_CONTROLS) {
  const publicRange = PHYSICS_PARAM_UI_RANGES[control.key];
  if (!publicRange || publicRange[0] !== control.range[0] || publicRange[1] !== control.range[1]) {
    throw new Error(`调参控件 ${control.key} 的范围与 PHYSICS_PARAM_UI_RANGES 不一致`);
  }
}
