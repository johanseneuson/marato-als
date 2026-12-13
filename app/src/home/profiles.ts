import type { Visit } from "../types";

// Eight demo profiles, picked from real rows of the cohort by plain rules on the visits (no model involved),
// so the same patients come back every time for the same data.
export type ProfileKey = "early" | "slow" | "middle" | "limbs" | "fast" | "bulbar" | "breathing" | "advanced";
// Card order, so also the 0001..0008 numbering on the page.
export const PROFILE_ORDER: ProfileKey[] = ["early", "slow", "middle", "limbs", "bulbar", "breathing", "fast", "advanced"];

const BULBAR = ["q1_speech", "q2_salivation", "q3_swallowing"];
const MOTOR = ["q4_handwriting", "q5_cutting", "q6_dressing", "q7_turning", "q8_walking", "q9_stairs"];

export interface Traits {
  id: string;
  visits: Visit[];
  onset: string | null;
  total: number; // ALSFRS-R at the last visit
  slope: number; // points lost per month, first to last visit
  bulbar: number | null;
  fvcDrop: number | null; // FVC % predicted, first minus last
  motor: number | null; // fine + gross motor (0 to 24) at the last visit
}

export function traitsOf(id: string, visits: Visit[]): Traits | null {
  const scored = visits.filter((v) => v.alsfrs_total !== null);
  if (scored.length < 2) return null;
  const first = scored[0], last = scored[scored.length - 1];
  const months = (last.visit_day - first.visit_day) / 30.44;
  if (months <= 0) return null;
  const lastV = visits[visits.length - 1];
  const bulbar = BULBAR.some((q) => lastV.alsfrs[q] == null) ? null : BULBAR.reduce((s, q) => s + (lastV.alsfrs[q] as number), 0);
  const fvc = visits.filter((v) => v.fvc_pct_pred !== null);
  return {
    id,
    visits,
    onset: visits[0].onset,
    total: last.alsfrs_total as number,
    slope: ((first.alsfrs_total as number) - (last.alsfrs_total as number)) / months,
    bulbar,
    motor: MOTOR.some((q) => lastV.alsfrs[q] == null) ? null : MOTOR.reduce((s, q) => s + (lastV.alsfrs[q] as number), 0),
    fvcDrop: fvc.length >= 2 ? (fvc[0].fvc_pct_pred as number) - (fvc[fvc.length - 1].fvc_pct_pred as number) : null,
  };
}

export function pickProfiles(pool: Traits[]): Partial<Record<ProfileKey, Traits>> {
  const taken = new Set<string>();
  const out: Partial<Record<ProfileKey, Traits>> = {};
  const best = (key: ProfileKey, rows: Traits[], score: (t: Traits) => number) => {
    const free = rows.filter((t) => !taken.has(t.id));
    if (!free.length) return;
    const pick = free.reduce((a, b) => (score(b) > score(a) ? b : a));
    taken.add(pick.id);
    out[key] = pick;
  };
  const followed = pool.filter((t) => t.visits.length >= 3);
  best("early", pool, (t) => t.total - t.slope);
  best("advanced", pool, (t) => -t.total);
  best("bulbar", pool.filter((t) => t.onset === "bulbar" && t.bulbar !== null), (t) => -(t.bulbar as number));
  best("breathing", pool.filter((t) => t.fvcDrop !== null), (t) => t.fvcDrop as number);
  best("slow", followed.length ? followed : pool, (t) => -t.slope);
  best("fast", pool, (t) => t.slope);
  // Picked last, so the six above stay the same patients as before.
  best("middle", pool, (t) => -Math.abs(t.total - 30));
  const limbs = pool.filter((t) => t.onset === "spinal" && t.motor !== null);
  best("limbs", limbs.length ? limbs : pool.filter((t) => t.motor !== null), (t) => (t.bulbar ?? 0) - (t.motor as number));
  return out;
}
