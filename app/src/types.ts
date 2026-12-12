// Mirrors memory/CONTRACT.md.
export interface Sensor {
  neck_peak_vel_dps: number | null;
  neck_smoothness: number | null;
  neck_offplane_ratio: number | null;
  hold_s: number | null;
  // Research measures from the NeckSense phone app; absent or null when not measured (memory/CONTRACT.md).
  turn_peak_vel_dps?: number | null;
  turn_smoothness?: number | null;
  turn_offplane_ratio?: number | null;
  ddk_rate?: number | null;
  ddk_irregularity?: number | null;
}

export interface Visit {
  patient_id: string;
  synthetic: boolean;
  visit_day: number;
  alsfrs: Record<string, number | null>;
  alsfrs_total: number | null;
  weight_kg: number | null;
  weight_baseline_kg: number | null;
  fvc_pct_pred: number | null;
  onset: string | null;
  age: number | null;
  sex: string | null;
  days_since_onset: number | null;
  sensor?: Sensor | null;
}

export interface EventForecast {
  median_days: number;
  p10_days: number;
  p90_days: number;
  curve: number[][]; // [day from as_of_day, probability still event-free]
}

export interface Driver {
  feature: string;
  change: number;
  effect_days: number;
  text: string;
}

export interface GuidelineItem {
  id: string;
  fired: boolean;
  title: string;
  measured: string;
  guideline: { quote: string; source: string };
  estimate: string;
}

export interface Forecast {
  patient_id: string;
  as_of_day: number;
  nutrition: EventForecast;
  niv: EventForecast;
  p_resp_first: number;
  act_before_day: number;
  drivers: Driver[];
  guidelines?: GuidelineItem[];
  summary_clinician: string;
  summary_family: string;
  model: string;
  synthetic_data: boolean;
}

export interface PatientRow {
  patient_id: string;
  synthetic: boolean;
  n_visits: number;
  onset: string | null;
}
