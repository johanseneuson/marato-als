import { useEffect, useState } from "react";

// Everything on this page comes from GET /api/model, i.e. data/models/metrics_<data>.json written by
// `python -m core.forecast train`. Nothing here is typed by hand.
type OutcomeMetrics = Record<string, number>;
interface Card {
  model: string;
  data: string;
  synthetic: boolean;
  label: string;
  generated: string;
  cohort: { patients: number; landmark_rows: number; train_patients: number; test_patients: number };
  split: string;
  horizons_days: number[];
  outcomes: { nutrition: string; niv: string; note: string };
  metrics: { nutrition: OutcomeMetrics; niv: OutcomeMetrics; which_first: OutcomeMetrics };
  calibration_figure: string;
  limitations: string[];
}

const OUTCOMES = [
  { key: "nutrition", label: "Nutrition (gastrostomy window)", color: "var(--series-nutrition)" },
  { key: "niv", label: "Breathing support (NIV criteria)", color: "var(--series-niv)" },
] as const;

const f2 = (x: number | undefined) => (x === undefined || Number.isNaN(x) ? "–" : x.toFixed(2));
const n0 = (x: number) => x.toLocaleString("en-US");

function Bar({ value, color, label }: { value: number; color: string; label: string }) {
  // AUC axis from 0.5 (chance) to 1.0
  const w = Math.max(0, Math.min(1, (value - 0.5) / 0.5)) * 100;
  return (
    <div className="mc-bar">
      <span className="mc-bar-label">{label}</span>
      <span className="mc-bar-track"><span style={{ width: `${w}%`, background: color }} /></span>
      <span className="mc-bar-value">{f2(value)}</span>
    </div>
  );
}

export default function ModelCard() {
  const [card, setCard] = useState<Card | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/model")
      .then(async (r) => (r.ok ? setCard(await r.json()) : setError(await r.text())))
      .catch(() => setError("API not reachable"));
  }, []);

  if (error)
    return (
      <section className="card">
        <h2>Model</h2>
        <p className="muted">No validation results available ({error}). Run <code>python -m core.forecast train --data proact</code>.</p>
      </section>
    );
  if (!card) return <p className="muted">Loading…</p>;

  const h = card.horizons_days;
  const last = h[h.length - 1];
  return (
    <div className="model-card">
      <div className="patient-head">
        <h1>How good is the forecast?</h1>
        <span className="badge" style={card.synthetic ? undefined : { background: "#e8f1fb", color: "#1c5cab", borderColor: "#b8d2f0" }}>
          {card.synthetic ? "SYNTHETIC" : "REAL PRO-ACT · HELD-OUT"}
        </span>
      </div>
      <p className="muted small">{card.label} · model {card.model} · {card.split} · generated {card.generated.replace("T", " ")}</p>

      <section className="card">
        <div className="stats">
          <div className="stat"><span className="stat-label">Patients</span><strong>{n0(card.cohort.patients)}</strong></div>
          <div className="stat"><span className="stat-label">Visits used (landmarks)</span><strong>{n0(card.cohort.landmark_rows)}</strong></div>
          <div className="stat"><span className="stat-label">Held-out test patients</span><strong>{n0(card.cohort.test_patients)}</strong></div>
        </div>
      </section>

      <div className="columns">
        <section className="card">
          <h2>Updating at every visit vs predicting once</h2>
          <p className="small muted">AUC at {last} days on follow-up visits of held-out patients (0.5 = chance, 1 = perfect).</p>
          {OUTCOMES.map((o) => (
            <div key={o.key} className="mc-pair">
              <strong className="small">{o.label}</strong>
              <Bar label="Updated each visit" value={card.metrics[o.key][`update_auc_${last}`]} color={o.color} />
              <Bar label="First visit only" value={card.metrics[o.key][`static_auc_${last}`]} color="#b9b7b0" />
            </div>
          ))}
          <p className="small">
            Which comes first (breathing vs nutrition): AUC <strong>{f2(card.metrics.which_first.auc)}</strong> on{" "}
            {n0(card.metrics.which_first.patients)} patients; breathing came first in{" "}
            {(100 * card.metrics.which_first.observed_resp_first).toFixed(0)}%.
          </p>
        </section>

        <section className="card">
          <h2>Accuracy on held-out patients</h2>
          <table className="mc-table">
            <thead>
              <tr><th></th>{OUTCOMES.map((o) => <th key={o.key} style={{ color: o.color }}>{o.key === "niv" ? "NIV" : "Nutrition"}</th>)}</tr>
            </thead>
            <tbody>
              <tr><td>C-index (all visits)</td>{OUTCOMES.map((o) => <td key={o.key}>{f2(card.metrics[o.key].c_index)}</td>)}</tr>
              {h.map((t) => (
                <tr key={t}><td>AUC {t} days</td>{OUTCOMES.map((o) => <td key={o.key}>{f2(card.metrics[o.key][`auc_${t}`])}</td>)}</tr>
              ))}
              <tr>
                <td>Brier {last} d (no-model reference)</td>
                {OUTCOMES.map((o) => (
                  <td key={o.key}>{f2(card.metrics[o.key][`brier_${last}`])} <span className="muted">({f2(card.metrics[o.key][`brier_reference_${last}`])})</span></td>
                ))}
              </tr>
              <tr><td>Test patients</td>{OUTCOMES.map((o) => <td key={o.key}>{n0(card.metrics[o.key].patients)}</td>)}</tr>
            </tbody>
          </table>
          <p className="small muted">Lower Brier is better; the reference predicts the same risk for everyone.</p>
        </section>
      </div>

      <section className="card">
        <h2>Calibration: predicted vs observed risk</h2>
        <img className="mc-figure" src={`/api/model/figure/${card.calibration_figure}`} alt="Calibration plot on held-out patients" />
      </section>

      <div className="columns">
        <section className="card">
          <h2>What counts as an event</h2>
          <p className="small"><strong>Nutrition:</strong> {card.outcomes.nutrition}.</p>
          <p className="small"><strong>NIV:</strong> {card.outcomes.niv}.</p>
          <p className="small muted">{card.outcomes.note}.</p>
        </section>
        <section className="card">
          <h2>Limitations</h2>
          <ul className="small mc-list">{card.limitations.map((l) => <li key={l}>{l}</li>)}</ul>
        </section>
      </div>
    </div>
  );
}
