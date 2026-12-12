// Passive daily head-motion monitoring (memory/PASSIVE_MONITORING.md). One row per day of daily aggregates.
export type FeatureKey = "turn_p90_yaw_vel" | "turn_ldlj" | "pitch_range" | "upright_frac" | "turns_per_h";

export interface Day {
  day: number; // 0 = first day of monitoring
  worn_min?: number | null;
  turn_p90_yaw_vel: number | null; // °/s, p90 peak yaw velocity of natural head turns
  turn_ldlj: number | null; // log dimensionless jerk per turn (negative; more negative = less smooth)
  pitch_range: number | null; // °, p5–p95 pitch over worn stationary minutes
  upright_frac: number | null; // fraction of worn minutes with the head within 15° of personal upright
  turns_per_h: number | null; // activity context, not used to alert
}

export interface PassiveData {
  patient_id: string;
  synthetic: boolean;
  days: Day[];
  alert_day?: number | null; // when the simulator already ran the detector
  source: "fixture" | "browser";
}

export interface FeatureSpec {
  key: FeatureKey;
  label: string;
  unit: string;
  detect: boolean; // one of the movement features the 2-of-3 rule uses
  format: (v: number) => string;
}

export const FEATURES: FeatureSpec[] = [
  { key: "turn_p90_yaw_vel", label: "Head-turn speed", unit: "°/s", detect: true, format: (v) => `${Math.round(v)} °/s` },
  { key: "turn_ldlj", label: "Turn smoothness", unit: "LDLJ", detect: true, format: (v) => v.toFixed(2) },
  { key: "pitch_range", label: "Up–down range used", unit: "°", detect: true, format: (v) => `${Math.round(v)}°` },
  { key: "upright_frac", label: "Time head upright", unit: "%", detect: false, format: (v) => `${Math.round(v * 100)}%` },
  { key: "turns_per_h", label: "Head turns per hour", unit: "/h", detect: false, format: (v) => `${Math.round(v)}/h` },
];
