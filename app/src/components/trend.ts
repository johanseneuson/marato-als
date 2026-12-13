// Per-patient linear trend over the patient's REAL phone tests: same method as core/trend.py (#315).
// x = session number, y = measured value. Theil-Sen slope with Sen's 95% interval (scipy's rank bounds).
import type { PatientTest } from "../api";
import type { Sensor } from "../types";

export const MIN_SESSIONS = 4;
export const RECENT = 4; // tests in the "recent" window for the accelerating flag [assumed]
const Z95 = 1.959963984540054;

export interface Fit {
  n: number;
  slope: number;
  lo: number;
  hi: number;
  intercept: number;
  residSd: number;
  start: number; // fitted value at the first session
  clear: boolean; // the 95% interval does not cross 0
}

const median = (v: number[]) => {
  const s = [...v].sort((a, b) => a - b);
  const n = s.length;
  return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2;
};
// Python's round(): halves go to the even neighbour.
const roundHalfEven = (x: number) => {
  const r = Math.round(x);
  return Math.abs(x % 1) === 0.5 && r % 2 !== 0 ? r - 1 : r;
};

export function fit(points: [number, number][]): Fit | null {
  const pts = points.filter(([, y]) => Number.isFinite(y));
  const n = pts.length;
  if (n < MIN_SESSIONS) return null;
  const slopes: number[] = [];
  for (let i = 0; i < n; i++)
    for (let j = i + 1; j < n; j++)
      if (pts[j][0] !== pts[i][0]) slopes.push((pts[j][1] - pts[i][1]) / (pts[j][0] - pts[i][0]));
  slopes.sort((a, b) => a - b);
  const m = slopes.length;
  const slope = median(slopes);
  const intercept = median(pts.map(([x, y]) => y - slope * x));
  const sigma = Math.sqrt((n * (n - 1) * (2 * n + 5)) / 18);
  const loI = Math.max(roundHalfEven((m - Z95 * sigma) / 2) - 1, 0);
  const hiI = Math.min(roundHalfEven((m + Z95 * sigma) / 2), m - 1);
  const lo = slopes[Math.min(loI, hiI)], hi = slopes[Math.max(loI, hiI)];
  const resid = pts.map(([x, y]) => y - (intercept + slope * x));
  const residSd = Math.sqrt(resid.reduce((s, r) => s + r * r, 0) / Math.max(n - 2, 1));
  return { n, slope, lo, hi, intercept, residSd, start: intercept + slope * pts[0][0], clear: lo > 0 || hi < 0 };
}

export interface Acceleration { early: Fit; recent: Fit; accelerating: boolean; }

/** Recent vs earlier slope (same rule as core/trend.py): the last RECENT tests against all before them. Flags
 * "accelerating" when the recent slope goes down and lies below the earlier fit's 95% lower bound. Higher is better
 * for every measure on the card. Null below 2 * RECENT tests. */
export function acceleration(points: [number, number][]): Acceleration | null {
  const pts = points.filter(([, y]) => Number.isFinite(y));
  if (pts.length < 2 * RECENT) return null;
  const early = fit(pts.slice(0, -RECENT)) as Fit;
  const recent = fit(pts.slice(-RECENT)) as Fit;
  return { early, recent, accelerating: recent.slope < 0 && recent.slope < early.lo };
}

/** Real tests only, oldest first, numbered 1..n. */
export function realSessions(tests: PatientTest[]): PatientTest[] {
  return tests.filter((t) => !t.synthetic).sort((a, b) => a.received_at.localeCompare(b.received_at));
}

/** What the card fits: the real tests once there are MIN_SESSIONS of them, else the synthetic demo series
 * (scripts/seed_tests.py), never a mix of the two. */
export function trendSessions(tests: PatientTest[]): { sessions: PatientTest[]; synthetic: boolean } {
  const real = realSessions(tests);
  if (real.length >= MIN_SESSIONS) return { sessions: real, synthetic: false };
  const synth = tests.filter((t) => t.synthetic).sort((a, b) => a.received_at.localeCompare(b.received_at));
  return synth.length >= MIN_SESSIONS ? { sessions: synth, synthetic: true } : { sessions: real, synthetic: false };
}

export function featureFit(sessions: PatientTest[], key: keyof Sensor): { points: [number, number][]; fit: Fit | null; acc: Acceleration | null } {
  const points: [number, number][] = [];
  sessions.forEach((t, i) => {
    const v = t.sensor?.[key];
    if (typeof v === "number" && Number.isFinite(v)) points.push([i + 1, v]);
  });
  return { points, fit: fit(points), acc: acceleration(points) };
}
