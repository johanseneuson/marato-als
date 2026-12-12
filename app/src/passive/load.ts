import patientExample from "../../../fixtures/patient_example.json";
import { simulateMonth } from "./mock";
import type { Day, PassiveData } from "./types";

// fixtures/passive_example.json comes from the simulator ticket (#54). A glob keeps the build working before it lands.
const found = import.meta.glob("../../../fixtures/passive_example.json", { eager: true, import: "default" });

export const DEMO_PATIENT = patientExample.patient_id;

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);

// Accepts `{ days: [...] }` or `{ daily: [...] }`, day index as `day` or `day_index`.
function fromFixture(raw: Record<string, unknown>): PassiveData | null {
  const rows = (raw.days ?? raw.daily) as Record<string, unknown>[] | undefined;
  if (!Array.isArray(rows) || rows.length < 15) return null;
  const days: Day[] = rows.map((r, i) => ({
    day: num(r.day) ?? num(r.day_index) ?? i,
    worn_min: num(r.worn_min),
    turn_p90_yaw_vel: num(r.turn_p90_yaw_vel) ?? num(r.turn_vel_p90), // core/passive.py names: turn_vel_p90, pitch_range_deg
    turn_ldlj: num(r.turn_ldlj),
    pitch_range: num(r.pitch_range) ?? num(r.pitch_range_deg),
    upright_frac: num(r.upright_frac),
    turns_per_h: num(r.turns_per_h),
  }));
  return {
    patient_id: typeof raw.patient_id === "string" ? raw.patient_id : DEMO_PATIENT,
    synthetic: raw.synthetic !== false,
    days,
    alert_day: num(raw.alert_day),
    source: "fixture",
  };
}

export function loadPassive(): PassiveData {
  const raw = Object.values(found)[0] as Record<string, unknown> | undefined;
  return (raw && fromFixture(raw)) || simulateMonth(DEMO_PATIENT);
}
