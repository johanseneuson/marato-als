import { createPortal } from "react-dom";
import { localeOf, monthsIn, useLang, useT, type Lang } from "../i18n";
import type { EventForecast, Forecast, Visit } from "../types";
import { displayId } from "../home/PatientsHome";
import "./report.css";

// One-page A4 visit report. Hidden on screen; when the user prints (button in the patient header), report.css hides
// everything else and prints only this. Strings live here, not in i18n.ts, so the report can change without touching
// the shared dictionary.
const S = {
  en: {
    title: "Visit report", visit: "Visit", of: "of", day: "day", printed: "Printed", forecast: "Forecast from this visit",
    nutrition: "Nutrition threshold", niv: "NIV criteria", actBefore: "Act before", median: "Median", range: "80% range",
    met: "already met", now: "now", respFirst: "Chance that NIV criteria come first", clinician: "For the neurologist",
    family: "For the patient and family", measurements: "Measurements", weight: "Weight (kg)", fvc: "FVC % pred.",
    total: "ALSFRS-R", swallow: "Swallowing (q3)", curve: "Chance the criterion has been reached", months: "months",
    drivers: "What changed since the last visit", none: "No change that moves the forecast.",
    print: "Print / save PDF",
    footer: "Research prototype, not a medical device. Events are proxies (weight loss or swallowing score; FVC or respiratory scores), not recorded gastrostomy or NIV dates. Model associations, not causes.",
    synthetic: "SYNTHETIC DATA: artificial patient, not a real person.",
  },
  es: {
    title: "Informe de visita", visit: "Visita", of: "de", day: "día", printed: "Impreso", forecast: "Previsión desde esta visita",
    nutrition: "Umbral nutricional", niv: "Criterios de VNI", actBefore: "Actuar antes de", median: "Mediana", range: "Rango del 80%",
    met: "ya cumplido", now: "ahora", respFirst: "Probabilidad de que los criterios de VNI lleguen primero", clinician: "Para el neurólogo",
    family: "Para el paciente y la familia", measurements: "Mediciones", weight: "Peso (kg)", fvc: "FVC % pred.",
    total: "ALSFRS-R", swallow: "Deglución (q3)", curve: "Probabilidad de haber alcanzado el criterio", months: "meses",
    drivers: "Qué ha cambiado desde la última visita", none: "Ningún cambio que mueva la previsión.",
    print: "Imprimir / guardar PDF",
    footer: "Prototipo de investigación, no es un producto sanitario. Los eventos son aproximaciones (pérdida de peso o puntuación de deglución; FVC o puntuaciones respiratorias), no fechas registradas de gastrostomía o VNI. Asociaciones del modelo, no causas.",
    synthetic: "DATOS SINTÉTICOS: paciente artificial, no una persona real.",
  },
  ca: {
    title: "Informe de visita", visit: "Visita", of: "de", day: "dia", printed: "Imprès", forecast: "Previsió des d'aquesta visita",
    nutrition: "Llindar nutricional", niv: "Criteris de VNI", actBefore: "Actuar abans de", median: "Mediana", range: "Interval del 80%",
    met: "ja assolit", now: "ara", respFirst: "Probabilitat que els criteris de VNI arribin primer", clinician: "Per al neuròleg",
    family: "Per al pacient i la família", measurements: "Mesures", weight: "Pes (kg)", fvc: "FVC % pred.",
    total: "ALSFRS-R", swallow: "Deglució (q3)", curve: "Probabilitat d'haver assolit el criteri", months: "mesos",
    drivers: "Què ha canviat des de l'última visita", none: "Cap canvi que mogui la previsió.",
    print: "Imprimeix / desa PDF",
    footer: "Prototip de recerca, no és un producte sanitari. Els esdeveniments són aproximacions (pèrdua de pes o puntuació de deglució; FVC o puntuacions respiratòries), no dates registrades de gastrostomia o VNI. Associacions del model, no causes.",
    synthetic: "DADES SINTÈTIQUES: pacient artificial, no una persona real.",
  },
} satisfies Record<Lang, Record<string, string>>;

export const reportLabel = (lang: Lang) => S[lang].print;

const met = (f: EventForecast) => f.p90_days === 0;
const NUT = "#2a6fbf", RESP = "#d4572a"; // DESIGN.md accents

function Curves({ forecast, lang }: { forecast: Forecast; lang: Lang }) {
  const s = S[lang];
  const W = 340, H = 150, L = 34, R = 8, T = 8, B = 22;
  const open = [
    { f: forecast.nutrition, color: NUT, name: s.nutrition },
    { f: forecast.niv, color: RESP, name: s.niv },
  ].filter((e) => !met(e.f));
  if (!open.length) return null;
  const xMax = 730;
  const x = (d: number) => L + (Math.min(d, xMax) / xMax) * (W - L - R);
  const y = (risk: number) => T + (1 - risk) * (H - T - B);
  const act = forecast.act_before_day;
  return (
    <figure className="vr-curves">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={s.curve}>
        {[0, 0.5, 1].map((r) => (
          <g key={r}>
            <line x1={L} x2={W - R} y1={y(r)} y2={y(r)} className="vr-grid" />
            <text x={L - 4} y={y(r) + 3} textAnchor="end" className="vr-tick">{r * 100}%</text>
          </g>
        ))}
        {[0, 6, 12, 18, 24].map((m) => (
          <text key={m} x={x(m * 30.44)} y={H - 6} textAnchor="middle" className="vr-tick">{m}</text>
        ))}
        {act > 0 && <line x1={x(act)} x2={x(act)} y1={T} y2={H - B} className="vr-act" />}
        {open.map((e) => (
          <polyline key={e.name} fill="none" stroke={e.color} strokeWidth={1.5}
            points={e.f.curve.filter(([d]) => d <= xMax).map(([d, p]) => `${x(d)},${y(1 - p)}`).join(" ")} />
        ))}
      </svg>
      <figcaption>
        {s.curve} ({s.months}). {open.map((e) => (
          <span key={e.name} className="vr-key"><i style={{ background: e.color }} />{e.name}</span>
        ))}
      </figcaption>
    </figure>
  );
}

export default function VisitReport({ visits, upTo, forecast }: { visits: Visit[]; upTo: number; forecast: Forecast | null }) {
  const lang = useLang();
  const t = useT();
  const s = S[lang];
  if (!forecast || !visits.length) return null;
  const shown = visits.slice(0, upTo + 1);
  const last = shown[shown.length - 1];
  const months = (d: number) => monthsIn(lang, d);
  const stat = (f: EventForecast) =>
    met(f) ? s.met : `${months(f.median_days)} (${s.range.toLowerCase()} ${months(f.p10_days)}–${months(f.p90_days)})`;
  const synthetic = last.synthetic || forecast.synthetic_data;
  const today = new Date().toLocaleDateString(localeOf(lang), { day: "numeric", month: "long", year: "numeric" });

  // Rendered straight under <body> so the print stylesheet can drop the whole app with display: none (no blank pages).
  return createPortal(
    <article className="visit-report" lang={lang}>
      <header className="vr-head">
        <div>
          <h1>{s.title} · {t("patient")} {displayId(last.patient_id)}</h1>
          <p>
            {s.visit} {upTo + 1} {s.of} {visits.length} ({s.day} {last.visit_day})
            {[last.age && `${last.age} ${t("years")}`, last.sex, last.onset && `${t("onset")}: ${last.onset}`]
              .filter(Boolean).map((x) => ` · ${x}`).join("")}
          </p>
        </div>
        <p className="vr-meta">Talaia · {s.printed} {today}<br />{t("model")}: {forecast.model}</p>
      </header>
      {synthetic && <p className="vr-synthetic">{s.synthetic}</p>}

      <section className="vr-forecast">
        <h2>{s.forecast}</h2>
        <table className="vr-stats">
          <tbody>
            <tr><th style={{ color: NUT }}>{s.nutrition}</th><td>{stat(forecast.nutrition)}</td></tr>
            <tr><th style={{ color: RESP }}>{s.niv}</th><td>{stat(forecast.niv)}</td></tr>
            <tr><th>{s.actBefore}</th><td><strong>{forecast.act_before_day > 0 ? months(forecast.act_before_day) : s.now}</strong></td></tr>
            <tr><th>{s.respFirst}</th><td>{Math.round(forecast.p_resp_first * 100)}%</td></tr>
          </tbody>
        </table>
        <Curves forecast={forecast} lang={lang} />
      </section>

      <section>
        <h2>{s.drivers}</h2>
        {forecast.drivers.length ? (
          <ul className="vr-drivers">
            {forecast.drivers.map((d) => (
              <li key={d.feature}>{d.text}: {Math.abs(d.effect_days)} {t("days")} {d.effect_days < 0 ? t("sooner") : t("later")}</li>
            ))}
          </ul>
        ) : <p>{s.none}</p>}
      </section>

      <section className="vr-notes">
        <div><h2>{s.clinician}</h2><p>{forecast.summary_clinician}</p></div>
        <div><h2>{s.family}</h2><p>{forecast.summary_family}</p></div>
      </section>

      <section>
        <h2>{s.measurements}</h2>
        <table className="vr-table">
          <thead>
            <tr><th>{s.visit}</th><th>{s.day[0].toUpperCase() + s.day.slice(1)}</th><th>{s.total}</th><th>{s.swallow}</th><th>{s.weight}</th><th>{s.fvc}</th></tr>
          </thead>
          <tbody>
            {shown.map((v, i) => (
              <tr key={v.visit_day}>
                <td>{i + 1}</td><td>{v.visit_day}</td><td>{v.alsfrs_total ?? "–"}</td><td>{v.alsfrs.q3_swallowing ?? "–"}</td>
                <td>{v.weight_kg ?? "–"}</td><td>{v.fvc_pct_pred ?? "–"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <footer className="vr-footer">{s.footer}</footer>
    </article>,
    document.body,
  );
}
