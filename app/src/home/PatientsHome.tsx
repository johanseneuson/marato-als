import { useEffect, useMemo, useState } from "react";
import { createPatient, getForecast, getNewPatients, getPatients, getVisits } from "../api";
import { fill, monthsIn, useLang, useT } from "../i18n";
import { domainScore, lossColor, lost } from "../three/domains";
import type { Forecast, PatientRow, Visit } from "../types";
import { pickProfiles, PROFILE_ORDER, type ProfileKey, traitsOf, type Traits } from "./profiles";
import { type HomeKey, useHomeT } from "./strings";

const POOL = 160; // patients read to pick the demo profiles from
const PAGE = 24;

// Kept for the session, so going back to the list does not pick again.
interface CardEntry {
  key: ProfileKey | null;
  p: Traits;
}
let picked: { pool: number; profiles: Partial<Record<ProfileKey, Traits>>; cards: CardEntry[] } | null = null;
const forecasts = new Map<string, Forecast>();
let prefetchStarted = false;

/** Warm up patient visits + the 8 card forecasts in the background (e.g. during Splash). */
export function prefetchPatientsHome() {
  if (prefetchStarted) return;
  prefetchStarted = true;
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
        picked = { pool, profiles, cards: nextCards };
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

export const RECENT_KEY = "als-compass.recent";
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
  const bulbar = domainScore(last, "bulbar");
  const resp = domainScore(last, "respiratory");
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
  const [onset, setOnset] = useState<"all" | "bulbar" | "spinal">("all");
  const [limit, setLimit] = useState(PAGE);
  const [added, setAdded] = useState<string[]>([]); // patients created for the phone app
  useEffect(() => {
    getNewPatients().then(({ data }) => setAdded(data)).catch(() => undefined);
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
      picked = { pool, profiles, cards: nextCards };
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

  const counts = useMemo(() => ({
    all: patients.length,
    bulbar: patients.filter((p) => p.onset === "bulbar").length,
    spinal: patients.filter((p) => p.onset === "spinal").length,
  }), [patients]);
  const q = query.trim().toLowerCase();
  const list = patients.filter((p) => (onset === "all" || p.onset === onset) && p.patient_id.toLowerCase().includes(q));
  const lastId = lastVisitedId();
  const lastPatient = lastId ? patients.find((p) => p.patient_id === lastId) ?? null : null;
  const backLabel = lang === "ca" ? "Torna a" : lang === "es" ? "Volver a" : "Back to";
  const addLabel = lang === "ca" ? "Afegeix pacient" : lang === "es" ? "Añadir paciente" : "Add patient";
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
              onChange={(e) => { setQuery(e.target.value); setLimit(PAGE); }} />
          </div>
          <button type="button" className="home-add" onClick={() => undefined}>
            <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
              <path d="M8 3.2v9.6M3.2 8h9.6" strokeLinecap="round" />
            </svg>
            <span>{addLabel}</span>
          </button>
          {lastPatient && (
            <a className="home-back" href={`#p/${lastPatient.patient_id}`}>
              <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                <path d="M10 3.5L5.5 8L10 12.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              <span>{backLabel} <strong>{lastPatient.patient_id}</strong></span>
            </a>
          )}
        </div>
        <div className="home-app">
          <button type="button" className="btn" onClick={addPatient}>+ {h("newPatient")}</button>
          {added.map((id) => (
            <a key={id} href={`#p/${id}`}>{id}</a>
          ))}
        </div>
      </header>

      {!q && (
        <section className="home-sec" aria-labelledby="h-profiles">
          <h2 id="h-profiles">{h("profiles")}</h2>
          {!cards ? (
            <p className="home-wait" role="status"><span className="loading-line" />{fill(h("picking"), { n: pool })}</p>
          ) : (
            <div className="profile-grid">
              {cards.map(({ key: k, p }) => {
                const f = forecasts.get(p.id);
                const lastV = p.visits[p.visits.length - 1];
                const bulbarScore = domainScore(lastV, "bulbar");
                const respScore = domainScore(lastV, "respiratory");
                const title = k ? h(k) : p.id;
                return (
                  <a key={p.id} className="pc" href={`#p/${p.id}`} aria-label={`${title}: ${fill(h("openPatient"), { id: p.id })}`}>
                    <Thumb f={f} visits={p.visits} />
                    <div className="pc-body">
                      <h3>{title}</h3>
                      <p className="pc-sub">{k ? `${p.id} · ` : ""}{h(onsetKey(p.onset))}</p>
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

      <section className="home-sec" aria-labelledby="h-all">
        <div className="home-sec-head">
          <h2 id="h-all">{h("all")}</h2>
          <div className="seg" role="group" aria-label={h("all")}>
            {(["all", "bulbar", "spinal"] as const).map((o) => (
              <button key={o} type="button" className={onset === o ? "on" : ""} aria-pressed={onset === o}
                onClick={() => { setOnset(o); setLimit(PAGE); }}>
                {h(o === "all" ? "chipAll" : o === "bulbar" ? "chipBulbar" : "chipSpinal")} <span className="seg-n">{counts[o]}</span>
              </button>
            ))}
          </div>
        </div>
        {list.length ? (
          <div className="all-grid">
            {list.slice(0, limit).map((p) => (
              <a key={p.patient_id} className="row-card" href={`#p/${p.patient_id}`}>
                <strong>{p.patient_id}</strong>
                <span>{h(onsetKey(p.onset))} · {fill(h("visitsN"), { n: p.n_visits })}</span>
              </a>
            ))}
          </div>
        ) : (
          <p className="muted">{h("none")}</p>
        )}
        {list.length > limit && (
          <button type="button" className="btn home-more" onClick={() => setLimit((n) => n + PAGE * 2)}>{h("more")}</button>
        )}
      </section>
    </div>
  );
}
