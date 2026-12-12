import { lazy, Suspense, useCallback, useEffect, useState } from "react";
import { getForecast, getVisits } from "../api";
import { fill, useLang, useT } from "../i18n";
import Replay, { usePrevious } from "../replay/Replay";
import { useTween } from "../replay/useTween";
import VisitReport, { reportLabel } from "../report/VisitReport";
import type { Forecast, Sensor, Visit } from "../types";
import ForecastPanel from "./ForecastPanel";
import LineChart from "./LineChart";
import SensorCard from "./SensorCard";
import "../three/three.css";
import "./PatientView.css";

const BodyMap = lazy(() => import("../three/BodyMap"));
const HeadReplay = lazy(() => import("../three/HeadReplay"));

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
  onOffline: (offline: boolean) => void;
}

export default function PatientView({ id, onOffline }: Props) {
  const lang = useLang();
  const t = useT();
  const [visits, setVisits] = useState<Visit[]>([]);
  const [upTo, setUpTo] = useState(0);
  const [forecast, setForecast] = useState<Forecast | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const onReading = useCallback(
    (sensor: Sensor) => setVisits((vs) => vs.map((v, i) => (i === vs.length - 1 ? { ...v, sensor } : v))),
    [],
  );
  const previous = usePrevious(visits, upTo);
  const moving = useTween(forecast);

  useEffect(() => {
    let live = true;
    setVisits([]);
    setForecast(null);
    setError(null);
    setLoaded(false);
    getVisits(id)
      .then(({ data, offline }) => {
        if (!live) return;
        onOffline(offline);
        setVisits(data.visits);
        setLoaded(true);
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

  // A patient created for the phone app has no clinic visits yet: only the tests.
  if (loaded && !visits.length) return <SensorCard patientId={id} />;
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

      {error && (
        <p className="error">
          {t("forecastUnavailable")}: {error}
        </p>
      )}

      {/* Full-width clinician forecast hero + visits bar right underneath (no wasted vertical whitespace) */}
      <section className="pv-hero">
        {forecast && <ForecastPanel forecast={moving ?? forecast} previous={previous} />}
        <Replay visits={visits} upTo={upTo} onChange={setUpTo} forecast={forecast} previous={previous} />
      </section>

      {forecast && (
        <div className="pv-bottom">
          <section>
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
            {forecast.guidelines?.length ? (
              <ul className="pv-guide-list">
                {forecast.guidelines.map((g) => (
                  <li key={g.id} className={`pv-guide-item${g.fired ? " fired" : ""}`} title={g.guideline.quote}>
                    <i className="pv-guide-dot" aria-hidden="true" />
                    <div className="pv-guide-body">
                      <div className="pv-guide-head">
                        <strong>{g.title}</strong>
                        <span className="pv-guide-src">{g.guideline.source.split("(")[0].trim()}</span>
                      </div>
                      <span className="pv-guide-meta">{g.measured}</span>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="pv-note-body">{forecast.summary_clinician}</p>
            )}
          </section>
        </div>
      )}

      <SensorCard patientId={id} onReading={onReading} />

      {/* Dedicated 3D section: Digestive & Respiratory system (left) + Cervical neck movement replay (right) */}
      <section className="pv-anatomy-section">
        <div className="pv-anatomy-grid">
          <div className="pv-anatomy-col">
            <h2>{fill(t("bodyMapAt"), { n: shown.length })}</h2>
            <Suspense fallback={<p className="muted small">{t("loading3d")}</p>}>
              <BodyMap shown={shown} />
            </Suspense>
          </div>
          <div className="pv-anatomy-col">
            <h2>{t("neckReplay")}</h2>
            <Suspense fallback={<p className="muted small">{t("loading3d")}</p>}>
              <HeadReplay shown={shown} start={start} />
            </Suspense>
            <p className="three-credit">
              3D head scan by Lee Perry-Smith (<a href="https://www.triplegangers.com/" target="_blank" rel="noreferrer">Infinite-Realities</a>),{" "}
              <a href="https://creativecommons.org/licenses/by/3.0/" target="_blank" rel="noreferrer">CC BY 3.0</a>, modified. Based on a work at triplegangers.com.
            </p>
          </div>
        </div>
      </section>

      {/* Actionable clinical threshold charts (Weight % & FVC %; full ALSFRS-R/table collapsed) */}
      <section className="pv-metrics">
        <div className="timelines">
          <LineChart
            title={t("weightChangeTitle")}
            unit="%"
            xMax={xMax}
            yDomain={[lowestWeight, 5]}
            threshold={{ y: -10, label: t("weightThreshLabel") }}
            series={[{ name: t("weightShort"), color: "var(--nutrition)", points: line(weightChange) }]}
          />
          <LineChart
            title={t("fvcTitle")}
            unit="%"
            xMax={xMax}
            yDomain={[0, 120]}
            threshold={{ y: 50, label: t("fvcThreshLabel") }}
            series={[{ name: "CVF", color: "var(--niv)", points: line((v) => v.fvc_pct_pred) }]}
          />
        </div>

        <details>
          <summary>{t("tableView")} · ALSFRS-R</summary>
          <div className="timelines" style={{ marginTop: 12 }}>
            <LineChart
              title={t("alsfrsTotalTitle")}
              xMax={xMax}
              yDomain={[0, 48]}
              series={[{ name: "Total", color: "var(--nutrition)", points: line((v) => v.alsfrs_total) }]}
            />
            <LineChart
              title={t("subscoresTitle")}
              xMax={xMax}
              yDomain={[0, 12]}
              series={[
                { name: t("bulbarShort"), color: "var(--nutrition)", points: line((v) => sum(v, BULBAR)) },
                { name: t("respiratoryShort"), color: "var(--niv)", points: line((v) => sum(v, RESPIRATORY)) },
              ]}
            />
          </div>
          <table>
            <thead>
              <tr>
                <th>{t("thVisit")}</th>
                <th>{t("thDay")}</th>
                <th>ALSFRS-R</th>
                <th>{t("bulbarShort")}</th>
                <th>{t("respiratoryShort")}</th>
                <th>{t("thWeightKg")}</th>
                <th>{t("thFvcPct")}</th>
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

      <p className="pv-foot">
        {(last.synthetic || forecast?.synthetic_data) && `${t("synthDemoPatient")} · `}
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
