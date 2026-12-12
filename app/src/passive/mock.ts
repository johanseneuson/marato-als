// SYNTHETIC month used until fixtures/passive_example.json exists (simulator ticket #54).
// Demo plan from memory/PASSIVE_MONITORING.md: 60 days, normal for 30, then a slow decline (assumed 2% per week on
// head-turn speed) with day-to-day noise and a few days without AirPods. Not real data, not a validated model.
import type { Day, PassiveData } from "./types";

function rng(seed: number) {
  let a = seed >>> 0;
  const uniform = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const normal = () => Math.sqrt(-2 * Math.log(1 - uniform())) * Math.cos(2 * Math.PI * uniform());
  return { uniform, normal };
}

const round = (v: number, d: number) => Math.round(v * 10 ** d) / 10 ** d;

export function simulateMonth(patientId: string, seed = 15, nDays = 60, declineStart = 30): PassiveData {
  const r = rng(seed);
  const days: Day[] = [];
  for (let day = 0; day < nDays; day++) {
    const weeks = Math.max(0, day - declineStart) / 7;
    if (r.uniform() < 0.07) {
      days.push({ day, worn_min: 0, turn_p90_yaw_vel: null, turn_ldlj: null, pitch_range: null, upright_frac: null, turns_per_h: null });
      continue;
    }
    days.push({
      day,
      worn_min: Math.round(150 + 60 * r.uniform()),
      turn_p90_yaw_vel: round(182 * (1 - 0.02 * weeks) * (1 + 0.05 * r.normal()), 1),
      turn_ldlj: round(-6.0 * (1 + 0.018 * weeks) + 0.22 * r.normal(), 2),
      pitch_range: round(52 * (1 - 0.015 * weeks) * (1 + 0.05 * r.normal()), 1),
      upright_frac: round(Math.min(0.98, 0.82 * (1 - 0.006 * weeks) + 0.03 * r.normal()), 3),
      turns_per_h: Math.round(32 + 5 * r.normal()),
    });
  }
  return { patient_id: patientId, synthetic: true, days, source: "browser" };
}
