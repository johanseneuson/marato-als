// Same detector as memory/PASSIVE_MONITORING.md Q4, run in the browser so the card works with any daily series:
// personal baseline from the first 14 valid days (median and MAD, log scale when the feature is positive),
// one-sided CUSUM in the decline direction with k = 0.5 SD and h = 5, alert when 2 of the 3 movement
// features cross h within 7 days. All thresholds are [assumed] textbook defaults.
import { FEATURES, type Day, type FeatureKey } from "./types";

export const BASELINE_DAYS = 14;
export const K = 0.5;
export const H = 5;
export const WINDOW = 7;

export interface Track {
  key: FeatureKey;
  center: number; // baseline median, original units
  low: number; // baseline band (median ± 2 robust SD), original units
  high: number;
  baselineEnd: number; // day the baseline was complete
  cusum: (number | null)[]; // per day, null before the baseline is complete or on missing days
  crossDay: number | null; // first day CUSUM ≥ H
}

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

export function track(days: Day[], key: FeatureKey): Track | null {
  const valid = days.filter((d) => d[key] !== null && Number.isFinite(d[key] as number));
  if (valid.length < BASELINE_DAYS) return null;
  const base = valid.slice(0, BASELINE_DAYS);
  const useLog = valid.every((d) => (d[key] as number) > 0);
  const f = (v: number) => (useLog ? Math.log(v) : v);
  const inv = (v: number) => (useLog ? Math.exp(v) : v);
  const values = base.map((d) => f(d[key] as number));
  const med = median(values);
  const sd = Math.max(1.4826 * median(values.map((v) => Math.abs(v - med))), 1e-6);
  const baselineEnd = base[base.length - 1].day;

  let s = 0;
  let crossDay: number | null = null;
  const cusum = days.map((d) => {
    const v = d[key];
    if (d.day <= baselineEnd || v === null) return null;
    const z = (med - f(v)) / sd; // positive when the value is below the person's own baseline (decline)
    s = Math.max(0, s + z - K);
    if (crossDay === null && s >= H) crossDay = d.day;
    return s;
  });
  return { key, center: inv(med), low: inv(med - 2 * sd), high: inv(med + 2 * sd), baselineEnd, cusum, crossDay };
}

// First day on which at least 2 movement features have crossed, with the crossings at most WINDOW days apart.
export function alertDay(tracks: Track[]): number | null {
  const crossings = tracks
    .filter((t) => FEATURES.find((f) => f.key === t.key)?.detect && t.crossDay !== null)
    .map((t) => t.crossDay as number)
    .sort((a, b) => a - b);
  for (let i = 1; i < crossings.length; i++) if (crossings[i] - crossings[i - 1] <= WINDOW) return crossings[i];
  return null;
}
