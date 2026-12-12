import { useEffect, useState } from "react";
import { getForecast, getVisits } from "../../api";
import type { Forecast, Visit } from "../../types";

function fmtDays(days: number, p90: number) {
  if (p90 === 0) return "Threshold met";
  const mo = Math.round(days / 30.44);
  return mo <= 1 ? `${Math.round(days)} d` : `~${mo} mo (${Math.round(days)} d)`;
}

export default function UpdatingSection() {
  const [visits, setVisits] = useState<Visit[]>([]);
  const [idx, setIdx] = useState(0);
  const [forecast, setForecast] = useState<Forecast | null>(null);
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    let live = true;
    getVisits("S0001").then(({ data, offline: off }) => {
      if (!live) return;
      setVisits(data.visits);
      setOffline(off);
      setIdx(0);
    });
    return () => void (live = false);
  }, []);

  useEffect(() => {
    if (!visits.length) return;
    let live = true;
    getForecast(visits.slice(0, idx + 1), "en")
      .then(({ data, offline: off }) => {
        if (!live) return;
        setForecast(data);
        setOffline(off);
      })
      .catch(() => undefined);
    return () => void (live = false);
  }, [visits, idx]);

  const current = visits[idx];
  const startDay = visits[0]?.visit_day ?? 0;

  return (
    <section id="updating" className="how-sec">
      <div className="how-sec-k">05 · Updating every visit</div>
      <h2>Watch the forecast refresh as visits arrive</h2>
      <p className="how-prose">
        Step through visits for a demo patient (<span className="synthetic-tag">Synthetic data</span>
        {offline ? " · offline fixture" : " · live API"}). At each visit, the model recomputes both event curves, the
        80% range, the act-before date, and the drivers that shifted the window.
      </p>

      <div className="how-fig">
        <div className="how-fig-head">
          <span className="how-fig-id">Fig. 5</span>
          <span className="how-fig-title">Visit-by-visit forecast update (patient S0001)</span>
          <span className="synthetic-tag">Synthetic data</span>
        </div>

        <div className="how-replay-bar" role="group" aria-label="Select clinic visit">
          {visits.map((v, i) => (
            <button
              key={v.visit_day}
              type="button"
              className={`how-step-btn${i === idx ? " on" : ""}`}
              onClick={() => setIdx(i)}
            >
              Visit {i + 1}
              <span className="how-mono"> mo {Math.round((v.visit_day - startDay) / 30.44)}</span>
            </button>
          ))}
        </div>

        {current && forecast ? (
          <div className="how-replay-grid">
            <div className="how-cell" title={`API field: act_before_day · model: ${forecast.model}`}>
              <span className="how-k">Act-before (25% risk)</span>
              <span className="how-v how-mono">{fmtDays(forecast.act_before_day, Math.min(forecast.nutrition.p90_days, forecast.niv.p90_days))}</span>
            </div>
            <div className="how-cell" title={`API field: nutrition.median_days · 80% range ${Math.round(forecast.nutrition.p10_days)}–${Math.round(forecast.nutrition.p90_days)} d`}>
              <span className="how-k">Nutrition median</span>
              <span className="how-v how-mono how-nut">{fmtDays(forecast.nutrition.median_days, forecast.nutrition.p90_days)}</span>
            </div>
            <div className="how-cell" title={`API field: niv.median_days · 80% range ${Math.round(forecast.niv.p10_days)}–${Math.round(forecast.niv.p90_days)} d`}>
              <span className="how-k">NIV median</span>
              <span className="how-v how-mono how-niv">{fmtDays(forecast.niv.median_days, forecast.niv.p90_days)}</span>
            </div>
            <div className="how-cell" title="API field: p_resp_first">
              <span className="how-k">Breathing first</span>
              <span className="how-v how-mono">{Math.round(forecast.p_resp_first * 100)}%</span>
            </div>
          </div>
        ) : (
          <p className="muted small">Loading demo patient visits…</p>
        )}

        {current && (
          <div className="how-fig-foot">
            <span className="how-mono">
              ALSFRS-R {current.alsfrs_total}/48 · q3 swallowing {current.alsfrs.q3_swallowing}/4 · FVC{" "}
              {current.fvc_pct_pred != null ? `${Math.round(current.fvc_pct_pred)}%` : "—"} · weight{" "}
              {current.weight_kg != null ? `${current.weight_kg.toFixed(1)} kg` : "—"}
            </span>
            <span className="muted">
              {forecast?.drivers?.[0]?.text ?? "Baseline visit — no prior visit to compare."}
            </span>
          </div>
        )}
      </div>
    </section>
  );
}
