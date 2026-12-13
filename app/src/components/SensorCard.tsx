import { useEffect, useRef, useState } from "react";
import { getPatientTests, makeCode, type PatientTest } from "../api";
import { useLang, useT, type Key } from "../i18n";
import type { Sensor } from "../types";
import TrendCard from "./TrendCard";
import "./SensorCard.css";

const POLL_MS = 3000;

const TEXT = {
  en: { title: "Tests from the phone app", connect: "Connect app", code: "Patient code",
    hint: "The patient types it on opening the Talaia app.", none: "No test received yet.", last: "Latest test",
    earlier: "All tests", synthetic: "synthetic", date: "Date", neck: "Head up and down", fresh: "New test received", columns: ["Up-down speed", "Head held", "Left-right speed", "Syllables"] },
  es: { title: "Pruebas desde la app del móvil", connect: "Conectar la app", code: "Código del paciente",
    hint: "El paciente lo escribe al abrir la app Talaia.", none: "Aún no se ha recibido ninguna prueba.",
    last: "Última prueba", earlier: "Todas las pruebas", synthetic: "sintético", date: "Fecha",
    neck: "Cabeza arriba y abajo", fresh: "Nueva prueba recibida", columns: ["Vel. arriba-abajo", "Cabeza sostenida", "Vel. lateral", "Sílabas"] },
  ca: { title: "Proves des de l'app del mòbil", connect: "Connecta l'app", code: "Codi del pacient",
    hint: "El pacient l'escriu en obrir l'app Talaia.", none: "Encara no s'ha rebut cap prova.", last: "Darrera prova",
    earlier: "Totes les proves", synthetic: "sintètic", date: "Data", neck: "Cap amunt i avall", fresh: "Prova nova rebuda", columns: ["Vel. amunt-avall", "Cap aguantat", "Vel. lateral", "Síl·labes"] },
};

type Field = { key: keyof Sensor; label: Key; format: (x: number) => string };
const FIELDS: Field[] = [
  { key: "neck_peak_vel_dps", label: "peakSpeed", format: (x) => `${Math.round(x)} °/s` },
  { key: "neck_smoothness", label: "smoothness", format: (x) => x.toFixed(1) },
  { key: "neck_offplane_ratio", label: "wobble", format: (x) => x.toFixed(2) },
  { key: "hold_s", label: "headHeld", format: (x) => `${x.toFixed(1)} s` },
];
const TURN_FIELDS: Field[] = [
  { key: "turn_peak_vel_dps", label: "turnPeak", format: (x) => `${Math.round(x)} °/s` },
  { key: "turn_smoothness", label: "turnSmooth", format: (x) => x.toFixed(1) },
  { key: "turn_offplane_ratio", label: "turnWobble", format: (x) => x.toFixed(2) },
];
const VOICE_FIELDS: Field[] = [
  { key: "ddk_rate", label: "ddkRate", format: (x) => `${x.toFixed(1)} /s` },
  { key: "ddk_irregularity", label: "ddkIrreg", format: (x) => x.toFixed(2) },
];
const has = (s: Sensor, fields: Field[]) => fields.some((f) => s[f.key] != null);

/** The patient's code for the phone app and the tests it has sent, refreshed every few seconds. */
export default function SensorCard({ patientId, onReading }: {
  patientId: string;
  onReading?: (sensor: Sensor) => void;
}) {
  const t = useT();
  const lang = useLang();
  const s = TEXT[lang];
  const [code, setCode] = useState<string | null>(null);
  const [tests, setTests] = useState<PatientTest[]>([]);
  const [fresh, setFresh] = useState(false);
  const count = useRef<number | null>(null);
  const callback = useRef(onReading);
  callback.current = onReading;

  useEffect(() => {
    let live = true;
    count.current = null;
    const poll = () =>
      getPatientTests(patientId)
        .then(({ data, offline }) => {
          if (!live) return;
          if (offline) { setTests(data.tests); return; } // bundled synthetic tests only: nothing live to listen to
          setCode(data.code);
          setTests(data.tests);
          if (count.current !== null && data.tests.length > count.current) {
            callback.current?.(data.tests[data.tests.length - 1].sensor);
            setFresh(true);
          }
          count.current = data.tests.length;
        })
        .catch(() => undefined);
    poll();
    const id = window.setInterval(poll, POLL_MS);
    return () => { live = false; window.clearInterval(id); };
  }, [patientId]);

  useEffect(() => {
    if (!fresh) return;
    const id = window.setTimeout(() => setFresh(false), 4000);
    return () => window.clearTimeout(id);
  }, [fresh]);

  const latest = tests[tests.length - 1];
  const date = (iso: string) => new Date(iso).toLocaleString(lang, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  const value = (sensor: Sensor, f: Field) => (sensor[f.key] == null ? "–" : f.format(sensor[f.key] as number));
  // One compact row per test part, like the 3D legends.
  const values = (sensor: Sensor, fields: Field[], label: string) =>
    has(sensor, fields) && (
      <li>
        <span className="sensor-part">{label}</span>
        {fields.map((f) => (
          <span key={f.key} className="sensor-val">
            {t(f.label)} <strong>{value(sensor, f)}</strong>
          </span>
        ))}
      </li>
    );
  const columns = [FIELDS[0], FIELDS[3], TURN_FIELDS[0], VOICE_FIELDS[0]];

  return (
    <section className={`card sensor-card${fresh ? " sensor-fresh" : ""}`}>
      <header className="sensor-head">
        <h2>{s.title}</h2>
        {code ? (
          <p className="sensor-code">
            {s.code} <strong>{code.slice(0, 3)} {code.slice(3)}</strong>
            <span className="muted small">{s.hint}</span>
          </p>
        ) : (
          <button type="button" className="sensor-connect" onClick={() => makeCode(patientId).then(({ data }) => setCode(data.code || null))}>
            {s.connect}
          </button>
        )}
      </header>

      {latest ? (
        <>
          <p className="muted small" aria-live="polite">
            {s.last}: {date(latest.received_at)}{latest.synthetic && ` · ${s.synthetic}`}
          </p>
          <ul className="sensor-values">
            {values(latest.sensor, FIELDS, s.neck)}
            {values(latest.sensor, TURN_FIELDS, t("turnGroup"))}
            {values(latest.sensor, VOICE_FIELDS, t("voiceGroup"))}
          </ul>
          {tests.length > 1 && (
            <>
              <h3 className="sensor-group">
                {s.earlier}
                {tests.every((x) => x.synthetic) && <span className="muted"> · {s.synthetic}</span>}
              </h3>
              <div className="sensor-history-wrap">
              <table className="sensor-history">
                <thead>
                  <tr>
                    <th>{s.date}</th>
                    {columns.map((f, i) => <th key={f.key}>{s.columns[i]}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {[...tests].reverse().map((test, i) => (
                    <tr key={`${test.received_at}-${i}`}>
                      <td>
                        {date(test.received_at)}
                        {test.synthetic && !tests.every((x) => x.synthetic) && <span className="sensor-tag">{s.synthetic}</span>}
                      </td>
                      {columns.map((f) => <td key={f.key}>{value(test.sensor, f)}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>
            </>
          )}
          <TrendCard tests={tests} />
        </>
      ) : (
        <p className="muted">{s.none}</p>
      )}
      <p className="muted small">
        {latest && `${t("researchMeasures")} `}
        {t("sensorNote")}
      </p>

      {fresh && <div className="sensor-toast" role="status">{s.fresh}</div>}
    </section>
  );
}
