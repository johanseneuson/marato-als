import { useEffect, useMemo, useState } from "react";
import { alertDay as findAlert, H, K, track, WINDOW, type Track } from "./detect";
import { fill, useLang, useT } from "../i18n";
import { DEMO_PATIENT, loadPassive } from "./load";
import Sparkline from "./Sparkline";
import { FEATURES } from "./types";
import "./passive.css";

// The webcam neck test (sensor/web) runs on port 5174 of the same machine, also when the demo is opened over the LAN.
const NECKSENSE_URL =
  (import.meta.env.VITE_NECKSENSE_URL as string | undefined) ?? `${location.protocol}//${location.hostname}:5174`;

const data = loadPassive();

const cusumAt = (t: Track | undefined, upTo: number) => {
  if (!t) return null;
  for (let i = Math.min(upTo, t.cusum.length - 1); i >= 0; i--) if (t.cusum[i] !== null) return t.cusum[i] as number;
  return null;
};

export default function PassiveCard({ patientId }: { patientId: string }) {
  const nDays = data.days.length;
  const lastDay = data.days[nDays - 1].day;
  const [day, setDay] = useState(lastDay);
  const [playing, setPlaying] = useState(false);
  const t = useT();
  const lang = useLang();
  const list = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} ${t("and")} ${xs[xs.length - 1]}`);

  const tracks = useMemo(
    () => FEATURES.map((f) => track(data.days, f.key)).filter((t): t is Track => t !== null),
    [],
  );
  const alert = data.alert_day ?? findAlert(tracks);
  const baselineEnd = Math.max(...tracks.map((t) => t.baselineEnd), 0);

  useEffect(() => {
    if (!playing) return;
    if (day >= lastDay) { setPlaying(false); return; }
    const id = window.setTimeout(() => setDay((d) => d + 1), 140);
    return () => window.clearTimeout(id);
  }, [playing, day, lastDay]);

  if (patientId !== data.patient_id && patientId !== DEMO_PATIENT) return null;

  const shown = data.days.filter((d) => d.day <= day);
  const fired = alert !== null && day >= alert;
  const drifting = FEATURES.filter((f) => f.detect && (cusumAt(tracks.find((t) => t.key === f.key), day) ?? 0) >= H / 2);
  const play = () => { if (day >= lastDay) setDay(Math.min(baselineEnd, lastDay)); setPlaying((p) => !p); };

  let status: { tone: string; text: string };
  if (day <= baselineEnd) status = { tone: "learn", text: t("pvLearn") };
  else if (fired) status = { tone: "alert", text: fill(t("pvAlert"), { n: (alert ?? 0) + 1 }) };
  else if (drifting.length) status = { tone: "drift", text: fill(t("pvDrift"), { f: list(drifting.map((f) => t(f.label).toLocaleLowerCase(lang))) }) };
  else status = { tone: "ok", text: t("pvOk") };

  return (
    <section className="card passive">
      <header className="passive-head">
        <div>
          <h2>{t("pvTitle")}</h2>
          <p className="muted small">{t("pvSub")}</p>
        </div>
        <span className="badge">{t("pvBadge")}</span>
      </header>

      <div className={`passive-status ${status.tone}`} role="status">
        <span>{status.text}</span>
        {fired && (
          <a className="passive-cta" href={NECKSENSE_URL} target="_blank" rel="noreferrer">
            {t("pvCta")}
          </a>
        )}
      </div>

      <div className="passive-controls">
        <button type="button" onClick={play} aria-label={playing ? t("pauseWord") : t("pvPlayAria")}>
          {playing ? t("pause") : t("pvPlay")}
        </button>
        <input type="range" min={0} max={lastDay} value={day} aria-label={t("pvDayAria")}
          onChange={(e) => { setPlaying(false); setDay(+e.target.value); }} />
        <span className="passive-day">{fill(t("pvDay"), { n: day + 1, m: lastDay + 1 })}</span>
      </div>

      <div className="passive-rows">
        {FEATURES.map((f) => {
          const tr = tracks.find((x) => x.key === f.key);
          const s = cusumAt(tr, day);
          const latest = [...shown].reverse().find((d) => d[f.key] !== null)?.[f.key] ?? null;
          return (
            <div key={f.key} className={`passive-row${f.detect ? "" : " context"}`}>
              <div className="passive-label">
                <strong>{t(f.label)}</strong>
                <span className="muted small">{latest === null ? t("pvNotWorn") : f.format(latest)}{tr && ` · ${fill(t("pvUsual"), { v: f.format(tr.center) })}`}</span>
              </div>
              <Sparkline days={shown} nDays={nDays} feature={f.key} label={t(f.label)} alertDay={fired ? alert : null}
                band={tr ? { low: tr.low, high: tr.high, center: tr.center, baselineEnd: tr.baselineEnd } : undefined} />
              {f.detect ? (
                <div className="cusum" title={t("pvCusumTitle")}>
                  <div className="cusum-bar"><i className={s !== null && s >= H ? "over" : ""}
                    style={{ width: `${Math.min(1, (s ?? 0) / H) * 100}%` }} /></div>
                  <span className="small">{s === null ? "–" : `${Math.min(s, H).toFixed(1)} / ${H}`}</span>
                </div>
              ) : (
                <span className="muted small cusum">{t("pvContext")}</span>
              )}
            </div>
          );
        })}
      </div>

      <p className="muted small">
        {fill(t("pvMethod"), { k: K, h: H, w: WINDOW })}
        {data.source === "browser" ? t("pvSrcBrowser") : t("pvSrcFixture")}
      </p>
    </section>
  );
}
