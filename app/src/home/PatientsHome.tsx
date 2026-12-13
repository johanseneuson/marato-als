import { useEffect, useState, useSyncExternalStore } from "react";
import { createPatient, getForecast, getNewPatients, getPatients, getPatientTests, getVisits, type PatientTest } from "../api";
import { fill, monthsIn, useLang, useT } from "../i18n";
import { domainScore, lossColor, lost } from "../three/domains";
import type { Forecast, PatientRow, Visit } from "../types";
import { pickProfiles, PROFILE_ORDER, type ProfileKey, traitsOf, type Traits } from "./profiles";
import { type HomeKey, useHomeT } from "./strings";

const POOL = 160; // patients read to pick the demo profiles from

// Kept for the session, so going back to the list does not pick again.
interface CardEntry {
  key: ProfileKey | null;
  p: Traits;
}
let picked: { pool: number; profiles: Partial<Record<ProfileKey, Traits>>; cards: CardEntry[] } | null = null;
const forecasts = new Map<string, Forecast>();
// Pages that show a patient's number or profile re-render once the picks are known (they load in the background).
let pickedVersion = 0;
let appIds: string[] = []; // patients created for the phone app, numbered after the eight demo cards
const pickListeners = new Set<() => void>();
function setPicked(next: NonNullable<typeof picked>) {
  picked = next;
  pickedVersion++;
  pickListeners.forEach((f) => f());
}
export function usePicks(): number {
  return useSyncExternalStore(
    (f) => (pickListeners.add(f), () => void pickListeners.delete(f)),
    () => pickedVersion,
  );
}
let prefetchStarted = false;

/** Warm up patient visits + the 8 card forecasts in the background (e.g. during Splash). */
export function prefetchPatientsHome() {
  if (prefetchStarted) return;
  prefetchStarted = true;
  getNewPatients()
    .then(({ data }) => {
      appIds = data;
      pickedVersion++;
      pickListeners.forEach((f) => f());
    })
    .catch(() => undefined);
  getPatients()
    .then(({ data }) => {
      const pool = Math.min(POOL, data.length);
      if (!pool || (picked && picked.pool === pool)) return;
      return inBatches(data.slice(0, pool), 24, (p) =>
        getVisits(p.patient_id).then(({ data: d }) => traitsOf(p.patient_id, d.visits)).catch(() => null),
      ).then((rows) => {
        const valid = rows.filter((r): r is Traits => r !== null);
        const profiles = pickProfiles(valid);
        const primary: CardEntry[] = PROFILE_ORDER.flatMap((k) =>
          profiles[k] ? [{ key: k, p: profiles[k]! }] : [],
        );
        const used = new Set(primary.map((c) => c.p.id));
        const extras: CardEntry[] = valid
          .filter((t) => !used.has(t.id))
          .slice(0, Math.max(0, 8 - primary.length))
          .map((p) => ({ key: null, p }));
        const nextCards = [...primary, ...extras].slice(0, 8);
        setPicked({ pool, profiles, cards: nextCards });
        for (const { p } of nextCards) {
          if (forecasts.has(p.id)) continue;
          getForecast(p.visits, "ca")
            .then(({ data: f }) => forecasts.set(p.id, f))
            .catch(() => undefined);
        }
      });
    })
    .catch(() => undefined);
}

export const RECENT_KEY = "talaia.recent";
export function rememberPatient(id: string) {
  try {
    const now = JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]") as string[];
    localStorage.setItem(RECENT_KEY, JSON.stringify([id, ...now.filter((x) => x !== id)].slice(0, 4)));
  } catch { /* storage off: no recent row */ }
}
const lastVisitedId = (): string | null => {
  try {
    const now = JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]") as string[];
    return now[0] ?? null;
  } catch {
    return null;
  }
};

/** The number shown for a demo patient: its card position, 0001..0008. Other patients keep their id. */
export function displayId(id: string): string {
  const i = picked ? picked.cards.findIndex((c) => c.p.id === id) : -1;
  if (i >= 0) return String(i + 1).padStart(4, "0");
  const j = appIds.indexOf(id);
  return j >= 0 ? String(9 + j).padStart(4, "0") : id;
}

export function profileOf(id: string): ProfileKey | null {
  if (!picked) return null;
  return (PROFILE_ORDER.find((k) => picked!.profiles[k]?.id === id) as ProfileKey | undefined) ?? null;
}

async function inBatches<T, R>(items: T[], size: number, fn: (x: T) => Promise<R>): Promise<R[]> {
  const out: R[] = [];
  for (let i = 0; i < items.length; i += size) out.push(...(await Promise.all(items.slice(i, i + size).map(fn))));
  return out;
}

const onsetKey = (o: string | null): HomeKey => (o === "bulbar" ? "onset_bulbar" : o === "spinal" ? "onset_spinal" : "onset_null");

// Compact anatomical silhouette of the upper respiratory (trachea + lungs) and digestive (oesophagus + stomach)
// tracts, coloured with the exact same severity ramp as the 3D BodyMap.
function OrganMini({ visits }: { visits: Visit[] }) {
  const last = visits[visits.length - 1];
  const bulbar = last ? domainScore(last, "bulbar") : null; // no visits yet (app patient): grey, not measured
  const resp = last ? domainScore(last, "respiratory") : null;
  const digFill = lossColor(lost(bulbar)).getStyle();
  const respFill = lossColor(lost(resp)).getStyle();

  return (
    <div className="pc-organs" aria-hidden="true">
      <svg viewBox="0 0 100 100" className="pc-organs-svg">
        {/* Subtle centered upper-torso frame */}
        <path
          d="M34 6 C34 2, 66 2, 66 6 L64 16 C78 20, 88 29, 90 44 L86 94 L14 94 L10 44 C12 29, 22 20, 36 16 Z"
          fill="#f6f6f5"
          stroke="#e5e5e5"
          strokeWidth="1.2"
        />
        {/* Respiratory system: trachea + bronchi + left & right lungs (centered) */}
        <g fill={respFill} stroke="#161616" strokeOpacity="0.22" strokeWidth="1">
          <rect x="47" y="12" width="6" height="19" rx="2" />
          <path d="M47 29 L38 36 L40 39 L49 32 L60 39 L62 36 L53 29 Z" />
          {/* Right lung (viewer's left) */}
          <path d="M43 27 C33 28, 22 38, 21 53 C20 64, 25 70, 34 70 C41 70, 44 66, 45 60 L45 31 Z" />
          {/* Left lung (viewer's right) */}
          <path d="M57 27 C67 28, 78 38, 79 53 C80 64, 75 70, 66 70 C59 70, 56 66, 55 60 L55 31 Z" />
        </g>
        {/* Digestive system: pharynx -> oesophagus -> stomach (centered) */}
        <g fill={digFill} stroke="#161616" strokeOpacity="0.28" strokeWidth="1">
          <path d="M48.5 7 L51.5 7 L51.5 70 C51.5 73, 54 74, 57 74 L57 77 C51 77, 48.5 74, 48.5 70 Z" />
          {/* J-shaped stomach */}
          <path d="M55 72 C62 69, 73 72, 75 80 C77 88, 68 93, 57 92 C47 91, 43 86, 46 80 C48 76, 51 73, 55 72 Z" />
        </g>
      </svg>
    </div>
  );
}

// Neck peak speed over the phone tests of an app patient (no clinic visits, so no forecast to draw).
function TestSpark({ tests }: { tests: PatientTest[] }) {
  const W = 130, H = 64, P = 7;
  const v = tests.map((x) => x.sensor.neck_peak_vel_dps as number);
  if (v.length < 2) return null;
  const lo = Math.min(...v), hi = Math.max(...v), span = hi - lo || 1;
  const d = v.map((y, i) => `${i ? "L" : "M"}${(P + (i / (v.length - 1)) * (W - 2 * P)).toFixed(1)},${(H - P - ((y - lo) / span) * (H - 2 * P)).toFixed(1)}`).join("");
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none">
      <line x1={P} x2={W - P} y1={H - P} y2={H - P} className="pc-axis" />
      <path d={d} stroke="var(--nutrition)" />
    </svg>
  );
}

// The forecast curves + live digestive/respiratory organ silhouette side-by-side.
function Thumb({ f, visits }: { f?: Forecast; visits: Visit[] }) {
  const W = 130, H = 64, P = 7;
  const xMax = f ? Math.max(360, ...[f.nutrition, f.niv].map((e) => e.curve[e.curve.length - 1][0])) : 360;
  const path = (curve: number[][], yOffset = 0) => {
    if (curve.length <= 1) {
      const y = P + (curve[0]?.[1] ?? 0) * (H - 2 * P) + yOffset;
      return `M${P},${y.toFixed(1)}L${W - P},${y.toFixed(1)}`;
    }
    return curve
      .map(([d, s], i) => `${i ? "L" : "M"}${(P + (Math.min(d, xMax) / xMax) * (W - 2 * P)).toFixed(1)},${(P + s * (H - 2 * P)).toFixed(1)}`)
      .join("");
  };
  const bothMet = !!f && f.nutrition.curve.length <= 1 && f.niv.curve.length <= 1;
  return (
    <div className="pc-thumb" aria-hidden="true">
      <div className="pc-curve">
        {f && (
          <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none">
            <line x1={P} x2={W - P} y1={H - P} y2={H - P} className="pc-axis" />
            <path d={path(f.nutrition.curve, 0)} stroke="var(--nutrition)" strokeDasharray={f.nutrition.curve.length <= 1 ? "4 3" : undefined} />
            <path d={path(f.niv.curve, bothMet ? 3 : 0)} stroke="var(--niv)" strokeDasharray={f.niv.curve.length <= 1 ? "4 3" : undefined} />
          </svg>
        )}
      </div>
      <OrganMini visits={visits} />
    </div>
  );
}

export default function PatientsHome({ patients }: { patients: PatientRow[] }) {
  const t = useT();
  const h = useHomeT();
  const lang = useLang();
  const [cards, setCards] = useState<CardEntry[] | null>(picked?.cards ?? null);
  const [, bump] = useState(0);
  const [query, setQuery] = useState("");
  const [added, setAdded] = useState<string[]>(appIds); // patients created for the phone app
  const [appTests, setAppTests] = useState<Record<string, { code: string | null; tests: PatientTest[] }>>({});
  useEffect(() => {
    getNewPatients()
      .then(({ data }) => {
        appIds = data;
        pickedVersion++;
        pickListeners.forEach((f) => f());
        setAdded(data);
        return Promise.all(data.map((id) => getPatientTests(id).then(({ data: d }) => [id, d] as const)));
      })
      .then((rows) => setAppTests(Object.fromEntries(rows)))
      .catch(() => undefined);
  }, []);
  const addPatient = () =>
    createPatient().then(({ data }) => {
      if (data.patient_id) window.location.hash = `p/${data.patient_id}`;
    }).catch(() => undefined);
  const pool = Math.min(POOL, patients.length);

  useEffect(() => {
    if (!patients.length) return;
    if (picked && picked.pool === pool) {
      if (!cards) setCards(picked.cards);
      return;
    }
    let live = true;
    inBatches(patients.slice(0, pool), 24, (p) =>
      getVisits(p.patient_id).then(({ data }) => traitsOf(p.patient_id, data.visits)).catch(() => null),
    ).then((rows) => {
      if (!live) return;
      const valid = rows.filter((r): r is Traits => r !== null);
      const profiles = pickProfiles(valid);
      const primary: CardEntry[] = PROFILE_ORDER.flatMap((k) =>
        profiles[k] ? [{ key: k, p: profiles[k]! }] : [],
      );
      const used = new Set(primary.map((c) => c.p.id));
      const extras: CardEntry[] = valid
        .filter((t) => !used.has(t.id))
        .slice(0, Math.max(0, 8 - primary.length))
        .map((p) => ({ key: null, p }));
      const nextCards = [...primary, ...extras].slice(0, 8);
      setPicked({ pool, profiles, cards: nextCards });
      setCards(nextCards);
    });
    return () => void (live = false);
  }, [patients, pool, cards]);

  useEffect(() => {
    if (!cards) return;
    let live = true;
    for (const { p } of cards) {
      if (forecasts.has(p.id)) continue;
      getForecast(p.visits, lang).then(({ data }) => {
        forecasts.set(p.id, data);
        if (live) bump((n) => n + 1);
      }).catch(() => undefined);
    }
    return () => void (live = false);
  }, [cards, lang]);

  const q = query.trim().toLowerCase();
  // Search filters the eight cards by number or description.
  const shown = (cards ?? []).filter(({ key: k, p }) => !q || `${displayId(p.id)} ${k ? h(k) : ""}`.toLowerCase().includes(q));
  const lastId = lastVisitedId();
  // Only the eight numbered patients are on this page now, so only offer to go back to one of them.
  const lastPatient = lastId && displayId(lastId) !== lastId ? patients.find((p) => p.patient_id === lastId) ?? null : null;
  const backLabel = lang === "ca" ? "Torna a" : lang === "es" ? "Volver a" : "Back to";
  const act = (f?: Forecast) => (!f ? "–" : f.act_before_day > 0 ? monthsIn(lang, f.act_before_day) : t("now"));

  return (
    <div className="home">
      <header className="home-head">
        <h1>{h("patients")}</h1>
        <div className="home-controls">
          <div className="home-find-wrap">
            <svg className="home-find-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
              <circle cx="7" cy="7" r="4.8" />
              <path d="M10.8 10.8L14 14" strokeLinecap="round" />
            </svg>
            <input className="home-find" type="search" placeholder={h("find")} aria-label={h("find")} value={query}
              onChange={(e) => setQuery(e.target.value)} />
          </div>
          <button type="button" className="home-add" onClick={addPatient}>
            <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
              <path d="M8 3.2v9.6M3.2 8h9.6" strokeLinecap="round" />
            </svg>
            <span>{h("newPatient")}</span>
          </button>
          {lastPatient && (
            <a className="home-back" href={`#p/${lastPatient.patient_id}`}>
              <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                <path d="M10 3.5L5.5 8L10 12.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              <span>{backLabel} <strong>{displayId(lastPatient.patient_id)}</strong></span>
            </a>
          )}
        </div>
      </header>

      {(
        <section className="home-sec" aria-labelledby="h-profiles">
          <h2 id="h-profiles">{h("profiles")}</h2>
          {!cards ? (
            <p className="home-wait" role="status"><span className="loading-line" />{fill(h("picking"), { n: pool })}</p>
          ) : (
            <div className="profile-grid">
              {!shown.length && <p className="muted">{h("none")}</p>}
              {shown.map(({ key: k, p }) => {
                const f = forecasts.get(p.id);
                const lastV = p.visits[p.visits.length - 1];
                const bulbarScore = domainScore(lastV, "bulbar");
                const respScore = domainScore(lastV, "respiratory");
                const title = k ? h(k) : displayId(p.id);
                return (
                  <a key={p.id} className="pc" href={`#p/${p.id}`} aria-label={`${title}: ${fill(h("openPatient"), { id: displayId(p.id) })}`}>
                    <Thumb f={f} visits={p.visits} />
                    <div className="pc-body">
                      <h3>{title}</h3>
                      <p className="pc-sub">{k ? `${displayId(p.id)} · ` : ""}{h(onsetKey(p.onset))}</p>
                      <div className="pc-sys">
                        <span>
                          <i className="pc-sys-dot" style={{ background: lossColor(lost(bulbarScore)).getStyle() }} />
                          <strong>{bulbarScore !== null ? `${bulbarScore}/12` : "–"}</strong>
                        </span>
                        <span>
                          <i className="pc-sys-dot" style={{ background: lossColor(lost(respScore)).getStyle() }} />
                          <strong>{respScore !== null ? `${respScore}/12` : "–"}</strong>
                        </span>
                      </div>
                    </div>
                    <dl className="pc-stats">
                      <div><dt>{t("actBefore")}</dt><dd>{act(f)}</dd></div>
                      <div><dt>ALSFRS-R</dt><dd>{p.total}<small>/48</small></dd></div>
                    </dl>
                  </a>
                );
              })}
            </div>
          )}
        </section>
      )}

      {added.length > 0 && !q && (
        <section className="home-sec" aria-labelledby="h-app">
          <h2 id="h-app">{h("appSection")}</h2>
          <div className="profile-grid">
            {added.map((id) => {
              const tests = (appTests[id]?.tests ?? []).filter((x) => x.sensor?.neck_peak_vel_dps != null);
              const last = tests[tests.length - 1];
              return (
                <a key={id} className="pc" href={`#p/${id}`} aria-label={`${h("appPatient")}: ${fill(h("openPatient"), { id: displayId(id) })}`}>
                  <div className="pc-thumb" aria-hidden="true">
                    <div className="pc-curve"><TestSpark tests={tests} /></div>
                    <OrganMini visits={[]} />
                  </div>
                  <div className="pc-body">
                    <h3>{h("appPatient")}</h3>
                    <p className="pc-sub">{displayId(id)} · {h("noVisits")}</p>
                    <div className="pc-sys"><span>{h("appCode")} <strong>{appTests[id]?.code ?? "–"}</strong></span></div>
                  </div>
                  <dl className="pc-stats">
                    <div><dt>{h("phoneTests")}</dt><dd>{tests.length}</dd></div>
                    <div><dt>{h("lastTest")}</dt><dd>{last ? new Date(last.received_at).toLocaleDateString(lang, { day: "numeric", month: "short" }) : "–"}</dd></div>
                  </dl>
                </a>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
