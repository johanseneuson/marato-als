import { lazy, Suspense, useCallback, useEffect, useState } from "react";
import { getForecast, getVisits } from "../api";
import { monthsIn, useLang, useT } from "../i18n";
import PassiveCard from "../passive/PassiveCard";
import Replay, { usePrevious } from "../replay/Replay";
import { useTween } from "../replay/useTween";
import VisitReport, { reportLabel } from "../report/VisitReport";
import type { Forecast, Sensor, Visit } from "../types";
import VoiceCard from "../voice/VoiceCard";
import ForecastPanel from "./ForecastPanel";
import LineChart from "./LineChart";
import "./PatientView.css";
import SensorCard from "./SensorCard";

const ThreeCard = lazy(() => import("../three/ThreeCard"));

export type PatientTab = "forecast" | "measurements" | "sensors";

const sum = (v: Visit, items: string[]) =>
  items.some((q) => v.alsfrs[q] === null) ? null : items.reduce((total, q) => total + (v.alsfrs[q] as number), 0);
const BULBAR = ["q1_speech", "q2_salivation", "q3_swallowing"];
const RESPIRATORY = ["q10_dyspnea", "q11_orthopnea", "q12_resp_insufficiency"];
const weightChange = (v: Visit) =>
  v.weight_kg === null || !v.weight_baseline_kg
    ? null
    : Math.round((1000 * (v.weight_kg - v.weight_baseline_kg)) / v.weight_baseline_kg) / 10;

interface Props {
  id: string;
  tab: PatientTab;
  onOffline: (offline: boolean) => void;
}

export default function PatientView({ id, tab, onOffline }: Props) {
  const lang = useLang();
  const t = useT();
  const [visits, setVisits] = useState<Visit[]>([]);
  const [upTo, setUpTo] = useState(0);
  const [forecast, setForecast] = useState<Forecast | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [noteRole, setNoteRole] = useState<"clinician" | "family">("clinician");
  const previous = usePrevious(visits, upTo);
  const moving = useTween(forecast);

  useEffect(() => {
    let live = true;
    setVisits([]);
    setForecast(null);
    setError(null);
    getVisits(id)
      .then(({ data, offline }) => {
        if (!live) return;
        onOffline(offline);
        setVisits(data.visits);
        setUpTo(data.visits.length - 1);
      })
      .catch((e: Error) => live && setError(e.message));
    return () => void (live = false);
  }, [id, onOffline]);

  useEffect(() => {
    let live = true;
    const known = visits.slice(0, upTo + 1);
    if (!known.length) return;
    getForecast(known, lang)
      .then(({ data, offline }) => {
        if (!live) return;
        onOffline(offline);
        setForecast(data);
        setError(null);
      })
      .catch((e: Error) => {
        if (!live) return;
        setForecast(null);
        setError(e.message);
      });
    return () => void (live = false);
  }, [visits, upTo, onOffline, lang]);

  const onReading = useCallback(
    (sensor: Sensor) => {
      setVisits((vs) => vs.map((v, i) => (i === vs.length - 1 ? { ...v, sensor } : v)));
      setUpTo(visits.length - 1);
    },
    [visits.length],
  );

  if (!visits.length) return <p className="muted">{error ?? t("loading")}</p>;

  const shown = visits.slice(0, upTo + 1);
  const last = shown[shown.length - 1];
  const start = visits[0].visit_day;
  const xMax = visits[visits.length - 1].visit_day - start;
  const line = (value: (v: Visit) => number | null) => shown.map((v) => ({ x: v.visit_day - start, y: value(v) }));
  const lowestWeight = Math.min(-15, ...visits.map((v) => weightChange(v) ?? 0));

  return (
    <div className="patient">
      <VisitReport visits={visits} upTo={upTo} forecast={forecast} />

      {tab === "forecast" && (
        <>
          <Replay visits={visits} upTo={upTo} onChange={setUpTo} forecast={forecast} previous={previous} />
          {error && (
            <p className="error">
              {t("forecastUnavailable")}: {error}
            </p>
          )}
          {forecast && (
            <>
              <ForecastPanel forecast={moving ?? forecast} previous={previous} />
              <div className="pv-bottom">
                <section>
                  <span className="pv-k">{t("whatChanged")}</span>
                  {forecast.drivers.length ? (
                    <ul className="drivers" key={forecast.as_of_day}>
                      {forecast.drivers.map((d) => (
                        <li key={d.feature}>
                          <span>{d.text}</span>
                          <strong className={d.effect_days < 0 ? "sooner" : "later"}>
                            {d.effect_days < 0 ? "▼ " : "▲ "}
                            {Math.abs(d.effect_days)} {t("days")} {d.effect_days < 0 ? t("sooner") : t("later")}
                          </strong>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="muted small">{upTo === 0 ? t("firstVisit") : t("noChange")}</p>
                  )}
                </section>
                <section>
                  <div className="pv-note-head">
                    <span className="pv-k" style={{ margin: 0 }}>
                      {noteRole === "clinician" ? t("forNeurologist") : t("forFamily")}
                    </span>
                    <div className="pv-note-toggle" role="group" aria-label="Summary audience">
                      <button
                        type="button"
                        className={noteRole === "clinician" ? "on" : ""}
                        onClick={() => setNoteRole("clinician")}
                      >
                        Neurologist
                      </button>
                      <button
                        type="button"
                        className={noteRole === "family" ? "on" : ""}
                        onClick={() => setNoteRole("family")}
                      >
                        Family
                      </button>
                    </div>
                  </div>
                  <p className="pv-note-body">
                    {noteRole === "clinician" ? forecast.summary_clinician : forecast.summary_family}
                  </p>
                </section>
              </div>
            </>
          )}
        </>
      )}

      {tab === "measurements" && (
        <section>
          <span className="pv-k" style={{ marginBottom: 12 }}>
            {t("measurementsUpTo")} {upTo + 1}
          </span>
          <div className="timelines">
            <LineChart
              title="ALSFRS-R total (0 to 48)"
              xMax={xMax}
              yDomain={[0, 48]}
              series={[{ name: "Total", color: "var(--nutrition)", points: line((v) => v.alsfrs_total) }]}
            />
            <LineChart
              title="Subscores (0 to 12)"
              xMax={xMax}
              yDomain={[0, 12]}
              series={[
                { name: "Bulbar", color: "var(--nutrition)", points: line((v) => sum(v, BULBAR)) },
                { name: "Respiratory", color: "var(--niv)", points: line((v) => sum(v, RESPIRATORY)) },
              ]}
            />
            <LineChart
              title="Weight change from baseline"
              unit="%"
              xMax={xMax}
              yDomain={[lowestWeight, 5]}
              threshold={{ y: -10, label: "−10% threshold" }}
              series={[{ name: "Weight", color: "var(--nutrition)", points: line(weightChange) }]}
            />
            <LineChart
              title="FVC, % of predicted"
              unit="%"
              xMax={xMax}
              yDomain={[0, 120]}
              threshold={{ y: 50, label: "50% NIV threshold" }}
              series={[{ name: "FVC", color: "var(--niv)", points: line((v) => v.fvc_pct_pred) }]}
            />
          </div>
          <details open>
            <summary>{t("tableView")}</summary>
            <table>
              <thead>
                <tr>
                  <th>Visit</th>
                  <th>Day</th>
                  <th>ALSFRS-R</th>
                  <th>Bulbar</th>
                  <th>Respiratory</th>
                  <th>Weight (kg)</th>
                  <th>FVC %</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((v, i) => (
                  <tr key={v.visit_day}>
                    <td>{i + 1}</td>
                    <td>{v.visit_day}</td>
                    <td>{v.alsfrs_total ?? "–"}</td>
                    <td>{sum(v, BULBAR) ?? "–"}</td>
                    <td>{sum(v, RESPIRATORY) ?? "–"}</td>
                    <td>{v.weight_kg ?? "–"}</td>
                    <td>{v.fvc_pct_pred ?? "–"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
        </section>
      )}

      {tab === "sensors" && (
        <section>
          <div className="pv-sensors-top">
            <SensorCard patientId={last.patient_id} sensor={visits[visits.length - 1].sensor} onReading={onReading} />
            <VoiceCard />
          </div>
          <Suspense fallback={<p className="muted">{t("loading3d")}</p>}>
            <ThreeCard shown={shown} start={start} />
          </Suspense>
          <PassiveCard patientId={last.patient_id} />
        </section>
      )}

      <p className="pv-foot">
        {(last.synthetic || forecast?.synthetic_data) && "Synthetic demo patient · "}
        {t("disclaimer")}
        {forecast && ` · ${t("model")}: ${forecast.model}.`}
        {forecast && (
          <>
            {" · "}
            <button type="button" className="pv-print-btn" onClick={() => window.print()}>
              {reportLabel(lang)}
            </button>
          </>
        )}
      </p>
    </div>
  );
}
