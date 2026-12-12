import type { Visit } from "../types";

// Six demo profiles, picked from real rows of the cohort by plain rules on the visits (no model involved),
// so the same patients come back every time for the same data.
export type ProfileKey = "early" | "slow" | "fast" | "bulbar" | "breathing" | "advanced";
export const PROFILE_ORDER: ProfileKey[] = ["early", "slow", "bulbar", "breathing", "fast", "advanced"];

const BULBAR = ["q1_speech", "q2_salivation", "q3_swallowing"];

export interface Traits {
  id: string;
  visits: Visit[];
  onset: string | null;
  total: number; // ALSFRS-R at the last visit
  slope: number; // points lost per month, first to last visit
  bulbar: number | null;
  fvcDrop: number | null; // FVC % predicted, first minus last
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
  return out;
}
