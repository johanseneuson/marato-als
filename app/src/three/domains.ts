import { Color } from "three";
import type { Sensor, Visit } from "../types";

// ALSFRS-R domains, 3 items each, 0 to 12 points. The body regions they colour.
export const DOMAINS = {
  bulbar: { label: "Bulbar (speech, saliva, swallowing)", items: ["q1_speech", "q2_salivation", "q3_swallowing"] },
  fine: { label: "Fine motor (writing, cutting, dressing)", items: ["q4_handwriting", "q5_cutting", "q6_dressing"] },
  gross: { label: "Gross motor (turning, walking, stairs)", items: ["q7_turning", "q8_walking", "q9_stairs"] },
  respiratory: { label: "Respiratory (dyspnea, orthopnea, insufficiency)", items: ["q10_dyspnea", "q11_orthopnea", "q12_resp_insufficiency"] },
} as const;
export type Domain = keyof typeof DOMAINS;

export function domainScore(v: Visit, d: Domain): number | null {
  const values = DOMAINS[d].items.map((q) => v.alsfrs[q]);
  return values.some((x) => x === null || x === undefined) ? null : values.reduce((a, b) => a! + b!, 0)!;
}

// Function lost: 0 = full score (12), 1 = no function left (0). Null when not measured.
export const lost = (score: number | null) => (score === null ? null : 1 - score / 12);

const HEALTHY = new Color("#cdd9e6");
const MID = new Color("#f0913a");
const SEVERE = new Color("#b42318");
export const NOT_MEASURED = new Color("#b9b7b1");

export function lossColor(loss: number | null): Color {
  if (loss === null) return NOT_MEASURED.clone();
  const t = Math.min(1, Math.max(0, loss));
  return t < 0.5 ? HEALTHY.clone().lerp(MID, t / 0.5) : MID.clone().lerp(SEVERE, (t - 0.5) / 0.5);
}

export const hasSensor = (s: Sensor | null | undefined): s is Sensor =>
  !!s && s.neck_peak_vel_dps !== null && s.neck_peak_vel_dps !== undefined;
