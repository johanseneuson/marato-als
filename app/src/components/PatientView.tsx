import { lazy, Suspense, useCallback, useEffect, useState } from "react";
import { deletePatient, getForecast, getVisits } from "../api";
import { fill, useLang, useT } from "../i18n";
import Replay, { usePrevious } from "../replay/Replay";
import { useTween } from "../replay/useTween";
import VisitReport from "../report/VisitReport";
import type { Forecast, Sensor, Visit } from "../types";
import ForecastPanel from "./ForecastPanel";
import LineChart from "./LineChart";
import SensorCard from "./SensorCard";
import "../three/three.css";
import "./PatientView.css";

const BodyMap = lazy(() => import("../three/BodyMap"));
const BodyFull = lazy(() => import("../three/BodyFull"));
const HeadReplay = lazy(() => import("../three/HeadReplay"));

const sum = (v: Visit, items: string[]) =>
  items.some((q) => v.alsfrs[q] === null) ? null : items.reduce((total, q) => total + (v.alsfrs[q] as number), 0);
const BULBAR = ["q1_speech", "q2_salivation", "q3_swallowing"];
const RESPIRATORY = ["q10_dyspnea", "q11_orthopnea", "q12_resp_insufficiency"];
const weightChange = (v: Visit) =>
  v.weight_kg === null || !v.weight_baseline_kg
    ? null
    : Math.round((1000 * (v.weight_kg - v.weight_baseline_kg)) / v.weight_baseline_kg) / 10;

const DELETE_TEXT = {
  en: { button: "Delete patient", ask: "Delete patient", warn: "Their code and tests will be erased." },
  es: { button: "Eliminar paciente", ask: "¿Eliminar al paciente", warn: "Se borrarán su código y sus pruebas." },
  ca: { button: "Suprimeix pacient", ask: "Vols suprimir el pacient", warn: "S'esborraran el codi i les proves." },
};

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
  if (loaded && !visits.length) {
    const s = DELETE_TEXT[lang];
    const remove = () => {
      if (!window.confirm(`${s.ask} ${id}? ${s.warn}`)) return;
      deletePatient(id).then((ok) => { if (ok) window.location.hash = "pacients"; }).catch(() => undefined);
    };
    return (
      <>
        <SensorCard patientId={id} />
        <button type="button" className="pv-delete" onClick={remove}>{s.button}</button>
      </>
    );
  }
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

      {forecast && forecast.drivers.length > 0 && (
        <div className="pv-bottom">
          <ul className="pv-drivers-strip" key={forecast.as_of_day}>
            {forecast.drivers.map((d) => (
              <li key={d.feature} className="pv-driver-pill">
                <span>{d.text}</span>
                <strong className={d.effect_days < 0 ? "sooner" : "later"}>
                  {d.effect_days < 0 ? "▼ " : "▲ "}
                  {Math.abs(d.effect_days)} {t("days")} {d.effect_days < 0 ? t("sooner") : t("later")}
                </strong>
              </li>
            ))}
          </ul>
        </div>
      )}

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

      <SensorCard patientId={id} onReading={onReading} />

      {/* Dedicated 3D section: digestive & respiratory organs, whole body (no organs), cervical neck movement replay */}
      <section className="pv-anatomy-section">
        <div className="pv-anatomy-grid">
          <div className="pv-anatomy-col">
            <h2>{fill(t("bodyMapAt"), { n: shown.length })}</h2>
            <Suspense fallback={<p className="muted small">{t("loading3d")}</p>}>
              <BodyMap shown={shown} />
            </Suspense>
          </div>
          <div className="pv-anatomy-col">
            <h2>{fill(t("bodyFullAt"), { n: shown.length })}</h2>
            <Suspense fallback={<p className="muted small">{t("loading3d")}</p>}>
              <BodyFull shown={shown} />
            </Suspense>
          </div>
          {/* One colour scale for both the organs and the whole-body view (not the neck replay) */}
          <div className="three-scale pv-anatomy-scale small muted">
            <span>{t("fullFunction")}</span>
            <i className="ramp" />
            <span>{t("lostFunction")}</span>
            <span className="pulse-note">{t("pulsingNote")}</span>
          </div>
          <div className="pv-anatomy-col pv-anatomy-neck">
            <h2>{t("neckReplay")}</h2>
            <Suspense fallback={<p className="muted small">{t("loading3d")}</p>}>
              <HeadReplay shown={shown} start={start} />
            </Suspense>
          </div>
        </div>
      </section>
    </div>
  );
}
