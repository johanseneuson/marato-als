import { useEffect, useState } from "react";
import "./ModelCard.css";
import { fill, type Key, localeOf, useLang, useT } from "../i18n";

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

const OUTCOMES: { key: "nutrition" | "niv"; label: Key; short: Key; color: string }[] = [
  { key: "nutrition", label: "mcOutNutrition", short: "nutritionShort", color: "var(--series-nutrition)" },
  { key: "niv", label: "mcOutNiv", short: "nivShort", color: "var(--series-niv)" },
];

const f2 = (x: number | undefined) => (x === undefined || Number.isNaN(x) ? "–" : x.toFixed(2));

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

interface VoiceRes { auc: number; ci95: [number, number] }
interface VoiceTask { n: number; positives: number; hand_ddk: VoiceRes; ssl: VoiceRes; gap_ssl_minus_hand_ddk: VoiceRes }
interface VoiceModel { als_vs_healthy: VoiceTask; impaired_swallowing_in_als: VoiceTask }
interface Voice { models: { hubert: VoiceModel; wav2vec2?: VoiceModel } }

// T254 (real VOC-ALS, aggregates only) from GET /api/model/voice; the section is hidden if there are no results.
function VoiceSection() {
  const [v, setV] = useState<Voice | null>(null);
  const t = useT();
  useEffect(() => {
    fetch("/api/model/voice").then(async (r) => r.ok && setV(await r.json())).catch(() => undefined);
  }, []);
  if (!v) return null;
  const hub = v.models.hubert;
  const w2v = v.models.wav2vec2;
  const sgn = (x: number) => (x >= 0 ? "+" : "") + x.toFixed(2);
  const tasks: { key: "als_vs_healthy" | "impaired_swallowing_in_als"; title: string }[] = [
    { key: "als_vs_healthy", title: t("mvAls") },
    { key: "impaired_swallowing_in_als", title: fill(t("mvSwallow"), { p: hub.impaired_swallowing_in_als.positives, n: hub.impaired_swallowing_in_als.n }) },
  ];
  const a = hub.als_vs_healthy;
  return (
    <section className="card">
      <h2>{t("mvTitle")}</h2>
      <p className="small muted">{fill(t("mvIntro"), { n: a.n, a: a.positives, h: a.n - a.positives })}</p>
      <div className="columns">
        {tasks.map(({ key, title }) => {
          const g = hub[key].gap_ssl_minus_hand_ddk;
          return (
            <div key={key} className="mc-pair">
              <strong className="small">{title}</strong>
              <Bar label={t("mvSyllables")} value={hub[key].hand_ddk.auc} color="#b9b7b0" />
              <Bar label="HuBERT" value={hub[key].ssl.auc} color="#2f6f8f" />
              {w2v && <Bar label="wav2vec 2.0" value={w2v[key].ssl.auc} color="#8fb3c7" />}
              <p className="small">{fill(t("mvGap"), { g: sgn(g.auc), lo: sgn(g.ci95[0]), hi: sgn(g.ci95[1]) })}</p>
            </div>
          );
        })}
      </div>
      <p className="small muted">{t("mvNote")}</p>
    </section>
  );
}

export default function ModelCard() {
  const [card, setCard] = useState<Card | null>(null);
  const [error, setError] = useState<string | null>(null);
  const t = useT();
  const lang = useLang();
  const n0 = (x: number) => x.toLocaleString(localeOf(lang));

  useEffect(() => {
    fetch("/api/model")
      .then(async (r) => (r.ok ? setCard(await r.json()) : setError((await r.text()) || `HTTP ${r.status}`)))
      .catch(() => setError("API not reachable"));
  }, []);

  if (error)
    return (
      <div className="model-card">
        <section className="card">
          <h2>{t("model")}</h2>
          <p className="muted">{fill(t("mcNoResults"), { e: error })} <code>python -m core.forecast train --data proact</code>.</p>
        </section>
        <VoiceSection />
      </div>
    );
  if (!card) return <p className="muted">{t("loading")}</p>;

  const h = card.horizons_days;
  const last = h[h.length - 1];
  return (
    <div className="model-card">
      <div className="patient-head">
        <h1>{t("mcTitle")}</h1>
        <span className="badge" style={card.synthetic ? undefined : { background: "#e8f1fb", color: "#1c5cab", borderColor: "#b8d2f0" }}>
          {card.synthetic ? t("mcSynthetic") : t("mcReal")}
        </span>
      </div>
      <p className="muted small">{card.label} · {t("mcModel")} {card.model} · {card.split} · {t("mcGenerated")} {card.generated.replace("T", " ")}</p>

      <section className="card">
        <div className="stats">
          <div className="stat"><span className="stat-label">{t("patients")}</span><strong>{n0(card.cohort.patients)}</strong></div>
          <div className="stat"><span className="stat-label">{t("mcVisitsUsed")}</span><strong>{n0(card.cohort.landmark_rows)}</strong></div>
          <div className="stat"><span className="stat-label">{t("mcTestPatients")}</span><strong>{n0(card.cohort.test_patients)}</strong></div>
        </div>
      </section>

      <div className="columns">
        <section className="card">
          <h2>{t("mcUpdating")}</h2>
          <p className="small muted">{fill(t("mcAucNote"), { d: last })}</p>
          {OUTCOMES.map((o) => (
            <div key={o.key} className="mc-pair">
              <strong className="small">{t(o.label)}</strong>
              <Bar label={t("mcUpdated")} value={card.metrics[o.key][`update_auc_${last}`]} color={o.color} />
              <Bar label={t("mcFirstOnly")} value={card.metrics[o.key][`static_auc_${last}`]} color="#b9b7b0" />
            </div>
          ))}
          <p className="small">
            {fill(t("mcWhichFirst"), {
              auc: f2(card.metrics.which_first.auc),
              n: n0(card.metrics.which_first.patients),
              p: (100 * card.metrics.which_first.observed_resp_first).toFixed(0),
            })}
          </p>
        </section>

        <section className="card">
          <h2>{t("mcAccuracy")}</h2>
          <table className="mc-table">
            <thead>
              <tr><th></th>{OUTCOMES.map((o) => <th key={o.key} style={{ color: o.color }}>{t(o.short)}</th>)}</tr>
            </thead>
            <tbody>
              <tr><td>{t("mcCindex")}</td>{OUTCOMES.map((o) => <td key={o.key}>{f2(card.metrics[o.key].c_index)}</td>)}</tr>
              {h.map((d) => (
                <tr key={d}><td>{fill(t("mcAucDays"), { d })}</td>{OUTCOMES.map((o) => <td key={o.key}>{f2(card.metrics[o.key][`auc_${d}`])}</td>)}</tr>
              ))}
              <tr>
                <td>{fill(t("mcBrier"), { d: last })}</td>
                {OUTCOMES.map((o) => (
                  <td key={o.key}>{f2(card.metrics[o.key][`brier_${last}`])} <span className="muted">({f2(card.metrics[o.key][`brier_reference_${last}`])})</span></td>
                ))}
              </tr>
              <tr><td>{t("mcTestPatientsRow")}</td>{OUTCOMES.map((o) => <td key={o.key}>{n0(card.metrics[o.key].patients)}</td>)}</tr>
            </tbody>
          </table>
          <p className="small muted">{t("mcBrierNote")}</p>
        </section>
      </div>

      <section className="card">
        <h2>{t("mcCalibration")}</h2>
        <img className="mc-figure" src={`/api/model/figure/${card.calibration_figure}`} alt={t("mcCalibrationAlt")} />
      </section>

      <VoiceSection />

      <div className="columns">
        <section className="card">
          <h2>{t("mcEvent")}</h2>
          <p className="small"><strong>{t("nutritionShort")}:</strong> {card.outcomes.nutrition}.</p>
          <p className="small"><strong>{t("nivShort")}:</strong> {card.outcomes.niv}.</p>
          <p className="small muted">{card.outcomes.note}.</p>
        </section>
        <section className="card">
          <h2>{t("mcLimitations")}</h2>
          <ul className="small mc-list">{card.limitations.map((l) => <li key={l}>{l}</li>)}</ul>
          {t("mcEnglishNote") && <p className="small muted">{t("mcEnglishNote")}</p>}
        </section>
      </div>
    </div>
  );
}
