import forecasts from "./data/s0001_forecasts.json";
import build from "./data/build_stats.json";

// Every number the landing page shows, with where it comes from. Real PRO-ACT numbers are copied from
// paper/results/*.md (held-out patients); the demo patient's forecasts are baked by data/bake_forecasts.py.

export interface Prov {
  file: string; // results file or fixture in the repo
  data: "real" | "synthetic";
  rows?: string; // what it was evaluated on
  cmd: string; // command that reproduces it
}

export const COHORT = {
  patients: 9751,
  visits: 84890,
  prov: { file: "paper/results/T5.md", data: "real", rows: "PRO-ACT, all patients with ALSFRS-R visits", cmd: "python -m core.proact" } as Prov,
};

export interface Dumbbell {
  key: "rowNutFollow" | "rowNivFollow" | "rowNutVisits" | "rowNivVisits";
  outcome: "nut" | "niv";
  from: number;
  to: number;
  legend: "once" | "visits";
  prov: Prov;
}

export const DUMBBELLS: Dumbbell[] = [
  { key: "rowNutFollow", outcome: "nut", from: 0.72, to: 0.81, legend: "once",
    prov: { file: "paper/results/T8.md", data: "real", rows: "9,459 follow-up visits of 1,579 held-out patients", cmd: "python -m core.baseline --data proact" } },
  { key: "rowNivFollow", outcome: "niv", from: 0.70, to: 0.78, legend: "once",
    prov: { file: "paper/results/T8.md", data: "real", rows: "9,033 follow-up visits of 1,489 held-out patients", cmd: "python -m core.baseline --data proact" } },
  { key: "rowNutVisits", outcome: "nut", from: 0.76, to: 0.82, legend: "visits",
    prov: { file: "paper/results/T72.md", data: "real", rows: "1,679 patients at visit 1; 7,880 visits of 1,441 patients at visit 3+", cmd: "python -m core.eval_subgroups --data proact" } },
  { key: "rowNivVisits", outcome: "niv", from: 0.73, to: 0.79, legend: "visits",
    prov: { file: "paper/results/T72.md", data: "real", rows: "1,619 patients at visit 1; 7,544 visits of 1,357 patients at visit 3+", cmd: "python -m core.eval_subgroups --data proact" } },
];

export const WHICH_FIRST = {
  auc: 0.8, lo: 0.77, hi: 0.83, pred: 52.0, obs: 54.2,
  prov: { file: "paper/results/T71.md", data: "real", rows: "1,476 held-out patients (667 with a known order of events)", cmd: "python -m core.eval_order --data proact" } as Prov,
};

export const CITES = {
  ean2024: "Van Damme P, et al. EAN guideline on the management of ALS. Eur J Neurol 2024;31:e16264.",
  lizio2026: "Lizio A, et al. BMJ Neurol Open 2026;8:e001336.",
};

export const DEMO = forecasts as unknown as {
  baked: string;
  command: string;
  forecasts: Record<"visit1" | "visit2" | "visit3", {
    as_of_day: number;
    nutrition: { median_days: number; p10_days: number; p90_days: number; curve: [number, number][] };
    niv: { median_days: number; p10_days: number; p90_days: number; curve: [number, number][] };
    p_resp_first: number;
    act_before_day: number;
    inputs: { visit_day: number; alsfrs_total: number; weight_kg: number; fvc_pct_pred: number; swallowing: number };
  }>;
};

export const DEMO_PROV: Prov = {
  file: "app/src/landing/data/s0001_forecasts.json", data: "synthetic",
  rows: "Demo patient S0001 (fixtures/patient_example.json)", cmd: DEMO.command,
};

export const BUILD = build as {
  as_of_utc: string; people: number; merged_prs: number; tickets: number; questions_to_humans: number;
  merged_at_utc: string[]; commands: string[];
};
