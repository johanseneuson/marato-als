import { useEffect, useRef, useState } from "react";
import { getSensorLatest } from "../api";
import type { Sensor } from "../types";
import "./SensorCard.css";

// The NeckSense page is served by the app's dev server under /necksense/ (vite proxy), so it works over the tunnel too.
const NECKSENSE_URL = (import.meta.env.VITE_NECKSENSE_URL as string | undefined) ?? "/necksense/";
const POLL_MS = 3000;

const FIELDS: { key: keyof Sensor; label: string; format: (x: number) => string }[] = [
  { key: "neck_peak_vel_dps", label: "Peak turn speed", format: (x) => `${Math.round(x)} °/s` },
  { key: "neck_smoothness", label: "Smoothness (LDLJ)", format: (x) => x.toFixed(1) },
  { key: "neck_offplane_ratio", label: "Off-axis wobble", format: (x) => x.toFixed(2) },
  { key: "hold_s", label: "Head held up", format: (x) => `${x.toFixed(1)} s` },
];

/** Live neck test loop: open NeckSense on a phone, the dashboard polls the API and refreshes when a reading lands. */
export default function SensorCard({ patientId, sensor, onReading }: {
  patientId: string;
  sensor: Sensor | null | undefined;
  onReading: (sensor: Sensor) => void;
}) {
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

  const has = sensor && FIELDS.some((f) => sensor[f.key] !== null);
  const time = received && new Date(received).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });

  return (
    <section className={`card sensor-card${fresh > 0 ? " sensor-fresh" : ""}`} key={Math.abs(fresh)}>
      <header className="sensor-head">
        <div>
          <h2>NeckSense: 60-second neck test</h2>
          <p className="muted small">Webcam head tracking on a phone or laptop. Demo readings come from team members or the synthetic fixture, never from patients.</p>
        </div>
        <div className="sensor-actions">
          <a className="sensor-open" href={NECKSENSE_URL} target="_blank" rel="noreferrer" onClick={() => setListening(true)}>
            Open NeckSense ↗
          </a>
          <button type="button" className={listening ? "on" : ""} onClick={() => setListening((l) => !l)}
            aria-pressed={listening}>
            {listening ? "● Listening" : "Listen for a test"}
          </button>
        </div>
      </header>

      {listening && (
        <p className={`sensor-live${offline ? " off" : ""}`} role="status">
          {offline
            ? "API not reachable: live readings need the API running (python -m api.main)."
            : `Waiting for a reading for patient ${patientId}. Checking every ${POLL_MS / 1000} s.`}
        </p>
      )}

      {has ? (
        <dl className="sensor-values">
          {FIELDS.map((f) => (
            <div key={f.key}>
              <dt>{f.label}</dt>
              <dd>{sensor![f.key] === null ? "–" : f.format(sensor![f.key] as number)}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="muted">No neck test on the latest visit yet. Open NeckSense, do the test, press “Send”.</p>
      )}
      {time && <p className="muted small">Last reading received at {time}; forecast recomputed.</p>}
      <p className="muted small">
        The forecast model is trained on PRO-ACT, which has no sensor data, so neck features are shown next to the
        forecast but do not change its numbers yet.
      </p>

      {fresh > 0 && <div className="sensor-toast" role="status">New sensor reading ✓</div>}
    </section>
  );
}
