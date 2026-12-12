import { useEffect, useMemo, useState } from "react";
import { getForecast, getVisits } from "../api";
import { fill, localeOf, monthsIn, useLang } from "../i18n";
import type { Forecast, PatientRow } from "../types";
import "./cohort.css";
import { useCohortT } from "./strings";

const IN_FLIGHT = 6;
const FIRST_ROWS = 100;
const FIRST_PATIENTS = 120; // about 15 s; the full synthetic cohort (2,000) takes minutes on one API worker
const PER_SECOND = 8; // measured on a laptop, for the "about N min" hint

type Triage = Pick<Forecast, "p_resp_first" | "act_before_day"> & {
  nutrition: Pick<Forecast["nutrition"], "median_days" | "p90_days">;
  niv: Pick<Forecast["niv"], "median_days" | "p90_days">;
};
interface Row {
  patient: PatientRow;
  forecast: Triage;
}
interface CohortPage {
  id: string;
  total: number;
  done: number;
  failed: number;
  rows: Row[];
}

type Urgency = "met" | "now" | "lt3" | "m3to6" | "later";
const URGENCIES: Urgency[] = ["met", "now", "lt3", "m3to6", "later"];

const isMet = (f: Triage) => f.nutrition.p90_days === 0 || f.niv.p90_days === 0;
function urgency(f: Triage): Urgency {
  if (isMet(f)) return "met";
  if (f.act_before_day <= 0) return "now";
  if (f.act_before_day < 91) return "lt3";
  if (f.act_before_day < 183) return "m3to6";
  return "later";
}

// Forecasts survive switching views, so coming back to the triage list is instant.
const cache = new Map<string, Forecast>();
// Rows the API computed itself (GET /api/cohort); `id` changes when the API restarts.
let served: { id: string; rows: Row[] } = { id: "", rows: [] };

// Note: every GET /api/patients/{id} and POST /api/forecast makes that patient the API's "current" one (where NeckSense
// readings attach). Loading stops when this view closes, and opening a patient fetches it again, which resets it.
export default function CohortView({ patients, onOpen }: { patients: PatientRow[]; onOpen: (id: string) => void }) {
  const t = useCohortT();
  const lang = useLang();
  const [rows, setRows] = useState<Row[]>(() =>
    patients.flatMap((p) => (cache.has(p.patient_id) ? [{ patient: p, forecast: cache.get(p.patient_id)! }] : [])));
  const [failed, setFailed] = useState(0);
  const [offline, setOffline] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [all, setAll] = useState(false);
  const [hideMet, setHideMet] = useState(false);
  const wanted = useMemo(() => (all ? patients : patients.slice(0, FIRST_PATIENTS)), [all, patients]);
  // "server": the API forecasts the whole cohort. "client": one request per patient (older API, mock or offline).
  const [source, setSource] = useState<"asking" | "server" | "client">("asking");
  const [serverTotal, setServerTotal] = useState(0);

  useEffect(() => {
    let live = true;
    let timer = 0;
    const poll = async () => {
      try {
        const res = await fetch(`/api/cohort?offset=${served.rows.length}`);
        if (!res.ok) throw new Error(String(res.status));
        const page = (await res.json()) as CohortPage;
        if (!live) return;
        if (page.id !== served.id) {
          const restarted = served.rows.length > 0;
          served = { id: page.id, rows: [] };
          if (restarted) return void poll(); // our offset belonged to the old run
        }
        served.rows = served.rows.concat(page.rows);
        setSource("server");
        setRows(served.rows);
        setFailed(page.failed);
        setServerTotal(page.total);
        if (page.done + page.failed < page.total) timer = window.setTimeout(poll, 1000);
      } catch {
        if (live) setSource((s) => (s === "server" ? s : "client"));
      }
    };
    void poll();
    return () => { live = false; window.clearTimeout(timer); };
  }, []);

  useEffect(() => {
    if (source !== "client") return;
    let live = true;
    const todo = wanted.filter((p) => !cache.has(p.patient_id));
    let next = 0;
    const worker = async () => {
      while (live && next < todo.length) {
        const p = todo[next++];
        try {
          const visits = await getVisits(p.patient_id);
          if (!live || !visits.data.visits.length) continue;
          const f = await getForecast(visits.data.visits);
          cache.set(p.patient_id, f.data);
          if (!live) return;
          if (visits.offline || f.offline) setOffline(true);
          setRows((r) => (r.some((x) => x.patient.patient_id === p.patient_id) ? r : [...r, { patient: p, forecast: f.data }]));
        } catch {
          if (live) setFailed((n) => n + 1);
        }
      }
    };
    for (let i = 0; i < IN_FLIGHT; i++) void worker();
    return () => void (live = false);
  }, [source, wanted]);

  const sorted = useMemo(
    () => [...rows].sort((a, b) =>
      URGENCIES.indexOf(urgency(a.forecast)) - URGENCIES.indexOf(urgency(b.forecast)) ||
      a.forecast.act_before_day - b.forecast.act_before_day ||
      a.patient.patient_id.localeCompare(b.patient.patient_id)),
    [rows],
  );
  const counts = useMemo(() => {
    const c = Object.fromEntries(URGENCIES.map((u) => [u, 0])) as Record<Urgency, number>;
    rows.forEach((r) => c[urgency(r.forecast)]++);
    return c;
  }, [rows]);

  const total = source === "server" ? serverTotal : wanted.length;
  const loading = rows.length + failed < total;
  const visible = hideMet ? sorted.filter((r) => !isMet(r.forecast)) : sorted;
  const shown = showAll ? visible : visible.slice(0, FIRST_ROWS);
  const mo = (d: number) => (d === 0 ? "–" : monthsIn(lang, d));
  const pct = (x: number) => `${Math.round(100 * x)}%`;

  return (
    <div className="cohort">
      <div className="patient-head">
        <h1>{t("title")}</h1>
        <span className="badge">{t("badge")}</span>
      </div>
      <p className="muted">{t("sub")}</p>

      <section className="card">
        <div className="cohort-counts">
          {URGENCIES.map((u) => (
            <div key={u} className={`cohort-count u-${u}`}>
              <strong>{counts[u].toLocaleString(localeOf(lang))}</strong>
              <span>{t(u)}</span>
            </div>
          ))}
        </div>
        <p className="small muted cohort-progress" aria-live="polite">
          {loading
            ? fill(t("progress"), { n: (rows.length + failed).toLocaleString(localeOf(lang)), m: total.toLocaleString(localeOf(lang)) })
            : fill(t("done"), { m: rows.length.toLocaleString(localeOf(lang)) })}
          {failed > 0 && ` ${fill(t("failed"), { n: failed })}`}
          {source === "client" && !all && patients.length > FIRST_PATIENTS && (
            <>
              {" "}{fill(t("limited"), { n: FIRST_PATIENTS, m: patients.length.toLocaleString(localeOf(lang)) })}{" "}
              <button type="button" className="link" onClick={() => setAll(true)}>
                {fill(t("loadAll"), { m: patients.length.toLocaleString(localeOf(lang)),
                  min: Math.max(1, Math.round((patients.length - FIRST_PATIENTS) / PER_SECOND / 60)) })}
              </button>
            </>
          )}
        </p>
        <label className="small cohort-hide">
          <input type="checkbox" checked={hideMet} onChange={(e) => setHideMet(e.target.checked)} /> {t("hideMet")}
        </label>
        {loading && <div className="cohort-bar"><i style={{ width: `${(100 * (rows.length + failed)) / Math.max(total, 1)}%` }} /></div>}
        {offline && <p className="offline">{t("offline")}</p>}
      </section>

      <section className="card cohort-table-card">
        <table className="cohort-table">
          <thead>
            <tr>
              <th>{t("patient")}</th><th>{t("onset")}</th><th>{t("visits")}</th><th>{t("actBefore")}</th>
              <th>{t("nutrition")}</th><th>{t("niv")}</th><th>{t("respFirst")}</th>
            </tr>
          </thead>
          <tbody>
            {shown.map(({ patient: p, forecast: f }) => {
              const u = urgency(f);
              return (
                <tr key={p.patient_id} tabIndex={0} aria-label={fill(t("open"), { id: p.patient_id })}
                  onClick={() => onOpen(p.patient_id)}
                  onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), onOpen(p.patient_id))}>
                  <td><strong>{p.patient_id}</strong></td>
                  <td>{p.onset ?? "–"}</td>
                  <td>{p.n_visits}</td>
                  <td><span className={`chip u-${u}`}>{u === "met" || u === "now" ? t(u) : `${t(u)} · ${mo(f.act_before_day)}`}</span></td>
                  <td>{f.nutrition.p90_days === 0 ? t("met") : mo(f.nutrition.median_days)}</td>
                  <td>{f.niv.p90_days === 0 ? t("met") : mo(f.niv.median_days)}</td>
                  <td>
                    <span className="resp-meter" aria-hidden><i style={{ width: pct(f.p_resp_first) }} /></span>
                    {pct(f.p_resp_first)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {!showAll && visible.length > FIRST_ROWS && (
          <button type="button" className="cohort-more" onClick={() => setShowAll(true)}>
            {fill(t("showAll"), { m: visible.length.toLocaleString(localeOf(lang)) })}
          </button>
        )}
      </section>
      <p className="muted small">{t("note")}</p>
    </div>
  );
}
