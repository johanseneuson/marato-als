import forecastExample from "../../fixtures/forecast_example.json";
import patientExample from "../../fixtures/patient_example.json";
import cohort from "../../fixtures/synth_small.json";
import phoneTests from "../../fixtures/phone_tests_synth.json";
import type { Forecast, PatientRow, Sensor, Visit } from "./types";

const FORCE_MOCK = import.meta.env.VITE_MOCK === "1";

const mockPatients = new Map<string, Visit[]>(
  [...cohort.patients, patientExample].map((p) => [p.patient_id, p.visits as Visit[]]),
);
// The example patient is the demo patient: list it first and drop the cohort entry with the same id.
const mockIds = [patientExample.patient_id, ...[...mockPatients.keys()].filter((id) => id !== patientExample.patient_id)];

export interface Result<T> {
  data: T;
  offline: boolean; // true when the data came from the bundled fixtures, not the API
}

async function call<T>(path: string, mock: () => T, body?: unknown): Promise<Result<T>> {
  if (!FORCE_MOCK) {
    try {
      const res = await fetch(path, body === undefined ? undefined : {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      if (res.ok) return { data: (await res.json()) as T, offline: false };
      // A 4xx is a real problem with the request: show it instead of hiding it behind mock data.
      if (res.status >= 400 && res.status < 500) throw new RangeError(`${res.status} ${await res.text()}`);
    } catch (error) {
      if (error instanceof RangeError) throw error;
    }
  }
  return { data: mock(), offline: true };
}

export const getPatients = () =>
  call<PatientRow[]>("/api/patients", () =>
    mockIds.map((id) => {
      const visits = mockPatients.get(id)!;
      return { patient_id: id, synthetic: visits[0].synthetic, n_visits: visits.length, onset: visits[0].onset };
    }),
  );

export const getVisits = (id: string) =>
  call<{ visits: Visit[] }>(`/api/patients/${encodeURIComponent(id)}`, () => ({ visits: mockPatients.get(id) ?? [] }));

// lang: the API writes summary_clinician/summary_family in en, es or ca. Offline the fixture notes stay in English.
export const getForecast = (visits: Visit[], lang: "en" | "es" | "ca" = "en") =>
  call<Forecast>(
    `/api/forecast?lang=${lang}`,
    () => {
      const last = visits[visits.length - 1];
      return { ...(forecastExample as unknown as Forecast), patient_id: last.patient_id, as_of_day: last.visit_day, model: "mock" };
    },
    { visits },
  );

export interface SensorLatest {
  seq: number; // goes up by one with every POST /api/sensor
  patient_id: string | null;
  visit_day: number | null;
  sensor: Sensor | null;
  received_at: string | null;
}

// Polled by the live neck test loop. Offline (bundled fixtures) there is no phone to listen to: seq stays -1.
export const getSensorLatest = () =>
  call<SensorLatest>("/api/sensor", () => ({ seq: -1, patient_id: null, visit_day: null, sensor: null, received_at: null }));

// Demo link with the phone app: a patient's random code and the tests sent with it.
export interface PatientTest {
  received_at: string;
  synthetic: boolean;
  sensor: Sensor;
}

// Synthetic phone tests for the demo patients (scripts/seed_tests.py --export), bundled so a hosted copy without our
// API, or with a stand-in API that keeps no tests, still shows them. Used only when the API has no tests at all.
const bundledTests = phoneTests as unknown as Record<string, PatientTest[]>;

export async function getPatientTests(id: string): Promise<Result<{ code: string | null; tests: PatientTest[] }>> {
  const res = await call<{ code: string | null; tests: PatientTest[] }>(`/api/patients/${encodeURIComponent(id)}/tests`,
    () => ({ code: null, tests: [] }));
  if (!res.data.tests.length && bundledTests[id]) return { ...res, data: { ...res.data, tests: bundledTests[id] } };
  return res;
}
export const makeCode = (id: string) =>
  call<{ code: string }>(`/api/patients/${encodeURIComponent(id)}/code`, () => ({ code: "" }), {});
export const getNewPatients = () => call<string[]>("/api/new-patients", () => []);
export const createPatient = () =>
  call<{ patient_id: string; code: string }>("/api/new-patients", () => ({ patient_id: "", code: "" }), {});
export async function deletePatient(id: string): Promise<boolean> {
  const res = await fetch(`/api/patients/${encodeURIComponent(id)}`, { method: "DELETE" });
  return res.ok;
}
