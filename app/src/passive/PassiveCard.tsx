import { useEffect, useMemo, useState } from "react";
import { alertDay as findAlert, H, K, track, WINDOW, type Track } from "./detect";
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
  if (day <= baselineEnd) status = { tone: "learn", text: `Learning this person's own baseline (first 14 days worn).` };
  else if (fired) status = { tone: "alert", text: `Sustained decline since day ${(alert ?? 0) + 1}: at least 2 of 3 movement features below this person's own baseline.` };
  else if (drifting.length) status = { tone: "drift", text: `Drift building in ${drifting.map((f) => f.label.toLowerCase()).join(" and ")}. Keep watching; no alert yet.` };
  else status = { tone: "ok", text: "Within this person's usual range." };

  return (
    <section className="card passive">
      <header className="passive-head">
        <div>
          <h2>Daily head movement, passive (AirPods)</h2>
          <p className="muted small">Everyday head turns while the earbuds are worn, compared with this person's own first two weeks.</p>
        </div>
        <span className="badge">SYNTHETIC: simulated daily data</span>
      </header>

      <div className={`passive-status ${status.tone}`} role="status">
        <span>{status.text}</span>
        {fired && (
          <a className="passive-cta" href={NECKSENSE_URL} target="_blank" rel="noreferrer">
            Take the 60-second neck test →
          </a>
        )}
      </div>

      <div className="passive-controls">
        <button type="button" onClick={play} aria-label={playing ? "Pause" : "Play the month day by day"}>
          {playing ? "❚❚ Pause" : "▶ Play the month"}
        </button>
        <input type="range" min={0} max={lastDay} value={day} aria-label="Day shown"
          onChange={(e) => { setPlaying(false); setDay(+e.target.value); }} />
        <span className="passive-day">Day {day + 1} of {lastDay + 1}</span>
      </div>

      <div className="passive-rows">
        {FEATURES.map((f) => {
          const t = tracks.find((x) => x.key === f.key);
          const s = cusumAt(t, day);
          const latest = [...shown].reverse().find((d) => d[f.key] !== null)?.[f.key] ?? null;
          return (
            <div key={f.key} className={`passive-row${f.detect ? "" : " context"}`}>
              <div className="passive-label">
                <strong>{f.label}</strong>
                <span className="muted small">{latest === null ? "not worn" : f.format(latest)}{t && ` · usual ${f.format(t.center)}`}</span>
              </div>
              <Sparkline days={shown} nDays={nDays} feature={f.key} label={f.label} alertDay={fired ? alert : null}
                band={t ? { low: t.low, high: t.high, center: t.center, baselineEnd: t.baselineEnd } : undefined} />
              {f.detect ? (
                <div className="cusum" title="CUSUM: running sum of days below the personal baseline">
                  <div className="cusum-bar"><i className={s !== null && s >= H ? "over" : ""}
                    style={{ width: `${Math.min(1, (s ?? 0) / H) * 100}%` }} /></div>
                  <span className="small">{s === null ? "–" : `${Math.min(s, H).toFixed(1)} / ${H}`}</span>
                </div>
              ) : (
                <span className="muted small cusum">context only</span>
              )}
            </div>
          );
        })}
      </div>

      <p className="muted small">
        Shaded band: median ± 2 robust SD of the first 14 days worn. Bar: one-sided CUSUM (k = {K}, alert at h = {H});
        the alert needs 2 of the 3 movement features within {WINDOW} days, then the active neck test confirms or clears it.
        Thresholds are textbook defaults [assumed]; in simulation they give about 2 false alerts per person-year
        (0.6 at h = 8; paper/results/T54.md). Gaps = AirPods not worn.
        {data.source === "browser" ? " Data generated in the browser (simulator fixture not available)." : " Data: fixtures/passive_example.json."}
      </p>
    </section>
  );
}
