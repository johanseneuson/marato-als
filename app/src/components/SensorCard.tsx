import { useEffect, useRef, useState } from "react";
import { getSensorLatest } from "../api";
import { useT, type Key } from "../i18n";
import type { Sensor } from "../types";
import "./SensorCard.css";

// The NeckSense page is served by the app's dev server under /necksense/ (vite proxy), so it works over the tunnel too.
const NECKSENSE_URL = (import.meta.env.VITE_NECKSENSE_URL as string | undefined) ?? "/necksense/";
const POLL_MS = 3000;

type Field = { key: keyof Sensor; label: Key; format: (x: number) => string };
const FIELDS: Field[] = [
  { key: "neck_peak_vel_dps", label: "peakSpeed", format: (x) => `${Math.round(x)} °/s` },
  { key: "neck_smoothness", label: "smoothness", format: (x) => x.toFixed(1) },
  { key: "neck_offplane_ratio", label: "wobble", format: (x) => x.toFixed(2) },
  { key: "hold_s", label: "headHeld", format: (x) => `${x.toFixed(1)} s` },
];
// Research measures from the phone app: shown only when the reading carries them.
const TURN_FIELDS: Field[] = [
  { key: "turn_peak_vel_dps", label: "turnPeak", format: (x) => `${Math.round(x)} °/s` },
  { key: "turn_smoothness", label: "turnSmooth", format: (x) => x.toFixed(1) },
  { key: "turn_offplane_ratio", label: "turnWobble", format: (x) => x.toFixed(2) },
];
const VOICE_FIELDS: Field[] = [
  { key: "ddk_rate", label: "ddkRate", format: (x) => `${x.toFixed(1)} /s` },
  { key: "ddk_irregularity", label: "ddkIrreg", format: (x) => x.toFixed(2) },
];
const measured = (s: Sensor | null | undefined, fields: Field[]) => !!s && fields.some((f) => s[f.key] != null);

/** Live neck test loop: open NeckSense on a phone, the dashboard polls the API and refreshes when a reading lands. */
export default function SensorCard({ patientId, sensor, onReading }: {
  patientId: string;
  sensor: Sensor | null | undefined;
  onReading: (sensor: Sensor) => void;
}) {
  const t = useT();
  const [listening, setListening] = useState(false);
  const [offline, setOffline] = useState(false);
  const [received, setReceived] = useState<string | null>(null);
  const [fresh, setFresh] = useState(0); // bumps on every new reading: re-keys the animation and shows the toast
  const seen = useRef<number | null>(null);
  const callback = useRef(onReading);
  callback.current = onReading;

  useEffect(() => {
    if (!listening) return;
    let live = true;
    seen.current = null;
    const poll = async () => {
      try {
        const { data, offline } = await getSensorLatest();
        if (!live) return;
        setOffline(offline);
        if (offline) return;
        if (seen.current !== null && data.seq > seen.current && data.patient_id === patientId && data.sensor) {
          callback.current(data.sensor);
          setReceived(data.received_at);
          setFresh((n) => n + 1);
        }
        seen.current = data.seq;
      } catch {
        if (live) setOffline(true);
      }
    };
    poll();
    const id = window.setInterval(poll, POLL_MS);
    return () => { live = false; window.clearInterval(id); };
  }, [listening, patientId]);

  useEffect(() => {
    if (!fresh) return;
    const id = window.setTimeout(() => setFresh((n) => -Math.abs(n)), 4000); // negative = toast hidden, count kept
    return () => window.clearTimeout(id);
  }, [fresh]);

  const hasNeck = measured(sensor, FIELDS);
  const hasTurn = measured(sensor, TURN_FIELDS);
  const hasVoice = measured(sensor, VOICE_FIELDS);
  const has = hasNeck || hasTurn || hasVoice;
  const values = (fields: Field[], label?: Key) => (
    <>
      {label && <h3 className="sensor-group">{t(label)}</h3>}
      <dl className="sensor-values" aria-live="polite">
        {fields.map((f) => (
          <div key={f.key}>
            <dt>{t(f.label)}</dt>
            <dd>{sensor![f.key] == null ? "–" : f.format(sensor![f.key] as number)}</dd>
          </div>
        ))}
      </dl>
    </>
  );
  const time = received && new Date(received).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });

  return (
    <section className={`card sensor-card${fresh > 0 ? " sensor-fresh" : ""}`} key={Math.abs(fresh)}>
      <header className="sensor-head">
        <div>
          <h2>{t("necksenseTitle")}</h2>
          <p className="muted small">{t("necksenseSub")}</p>
        </div>
        <div className="sensor-actions">
          <a className="sensor-open" href={NECKSENSE_URL} target="_blank" rel="noreferrer" onClick={() => setListening(true)}>
            {t("openNecksense")}
          </a>
          <button type="button" className={listening ? "on" : ""} onClick={() => setListening((l) => !l)}
            aria-pressed={listening}>
            {listening ? t("listening") : t("listen")}
          </button>
        </div>
      </header>

      {listening && (
        <p className={`sensor-live${offline ? " off" : ""}`} role="status">
          {offline
            ? t("apiDown")
            : `${t("waitingFor")} ${patientId}. ${t("checkingEvery")} ${POLL_MS / 1000} s.`}
        </p>
      )}

      {has ? (
        <>
          {hasNeck && values(FIELDS)}
          {hasTurn && values(TURN_FIELDS, "turnGroup")}
          {hasVoice && values(VOICE_FIELDS, "voiceGroup")}
          {(hasTurn || hasVoice) && <p className="muted small">{t("researchMeasures")}</p>}
        </>
      ) : (
        <p className="muted">{t("noNeckTest")}</p>
      )}
      {time && <p className="muted small">{t("lastReading")} {time}; {t("recomputed")}.</p>}
      <p className="muted small">
        {t("sensorNote")}
      </p>

      {fresh > 0 && <div className="sensor-toast" role="status">{t("newReading")}</div>}
    </section>
  );
}
