import { useEffect, useMemo, useState } from "react";
import { getForecast, getVisits } from "../api";
import { fill, localeOf, monthsIn, useLang, useT } from "../i18n";
import type { Forecast, PatientRow } from "../types";
import { pickProfiles, PROFILE_ORDER, type ProfileKey, traitsOf, type Traits } from "./profiles";
import { type HomeKey, useHomeT } from "./strings";

const POOL = 160; // patients read to pick the demo profiles from
const PAGE = 24;

// Kept for the session, so going back to the list does not pick again.
let picked: { pool: number; profiles: Partial<Record<ProfileKey, Traits>> } | null = null;
const forecasts = new Map<string, Forecast>();

export const RECENT_KEY = "als-compass.recent";
export function rememberPatient(id: string) {
  try {
    const now = JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]") as string[];
    localStorage.setItem(RECENT_KEY, JSON.stringify([id, ...now.filter((x) => x !== id)].slice(0, 4)));
  } catch { /* storage off: no recent row */ }
}
const recentIds = (): string[] => {
  try { return JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]"); } catch { return []; }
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

// The forecast curves as a thumbnail: chance each criterion has been reached, blue nutrition, red NIV.
function Thumb({ f }: { f?: Forecast }) {
  const W = 320, H = 120, P = 10;
  if (!f) return <div className="pc-thumb" aria-hidden="true" />;
  const xMax = Math.max(360, ...[f.nutrition, f.niv].map((e) => e.curve[e.curve.length - 1][0]));
  const path = (curve: number[][]) =>
    curve.map(([d, s], i) => `${i ? "L" : "M"}${(P + (Math.min(d, xMax) / xMax) * (W - 2 * P)).toFixed(1)},${(P + s * (H - 2 * P)).toFixed(1)}`).join("");
  return (
    <div className="pc-thumb" aria-hidden="true">
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none">
        <line x1={P} x2={W - P} y1={H - P} y2={H - P} className="pc-axis" />
        <path d={path(f.nutrition.curve)} stroke="var(--nutrition)" />
        <path d={path(f.niv.curve)} stroke="var(--niv)" />
      </svg>
    </div>
  );
}

export default function PatientsHome({ patients }: { patients: PatientRow[] }) {
  const t = useT();
  const h = useHomeT();
  const lang = useLang();
  const [profiles, setProfiles] = useState(picked?.profiles ?? null);
  const [, bump] = useState(0);
  const [query, setQuery] = useState("");
  const [onset, setOnset] = useState<"all" | "bulbar" | "spinal">("all");
  const [limit, setLimit] = useState(PAGE);
  const pool = Math.min(POOL, patients.length);

  useEffect(() => {
    if (!patients.length || (picked && picked.pool === pool)) return;
    let live = true;
    inBatches(patients.slice(0, pool), 8, (p) =>
      getVisits(p.patient_id).then(({ data }) => traitsOf(p.patient_id, data.visits)).catch(() => null),
    ).then((rows) => {
      if (!live) return;
      picked = { pool, profiles: pickProfiles(rows.filter((r): r is Traits => r !== null)) };
      setProfiles(picked.profiles);
    });
    return () => void (live = false);
  }, [patients, pool]);

  useEffect(() => {
    if (!profiles) return;
    let live = true;
    for (const k of PROFILE_ORDER) {
      const p = profiles[k];
      if (!p || forecasts.has(`${p.id}:${lang}`)) continue;
      getForecast(p.visits, lang).then(({ data }) => {
        forecasts.set(`${p.id}:${lang}`, data);
        if (live) bump((n) => n + 1);
      }).catch(() => undefined);
    }
    return () => void (live = false);
  }, [profiles, lang]);

  const counts = useMemo(() => ({
    all: patients.length,
    bulbar: patients.filter((p) => p.onset === "bulbar").length,
    spinal: patients.filter((p) => p.onset === "spinal").length,
  }), [patients]);
  const q = query.trim().toLowerCase();
  const list = patients.filter((p) => (onset === "all" || p.onset === onset) && p.patient_id.toLowerCase().includes(q));
  const byId = new Map(patients.map((p) => [p.patient_id, p]));
  const recent = recentIds().map((id) => byId.get(id)).filter((p): p is PatientRow => !!p);
  const act = (f?: Forecast) => (!f ? "–" : f.act_before_day > 0 ? monthsIn(lang, f.act_before_day) : t("now"));

  return (
    <div className="home">
      <header className="home-head">
        <h1>{h("patients")}</h1>
        <p className="home-lede">{h("lede")}</p>
        <input className="home-find" type="search" placeholder={h("find")} aria-label={h("find")} value={query}
          onChange={(e) => { setQuery(e.target.value); setLimit(PAGE); }} />
      </header>

      {recent.length > 0 && !q && (
        <section className="home-sec" aria-labelledby="h-recent">
          <h2 id="h-recent">{h("recent")}</h2>
          <div className="recent-row">
            {recent.map((p) => {
              const k = profileOf(p.patient_id);
              return (
                <a key={p.patient_id} className="recent" href={`#p/${p.patient_id}`}>
                  <strong>{p.patient_id}</strong>
                  <span>{k ? h(k) : h(onsetKey(p.onset))}</span>
                  <span>{fill(h("visitsN"), { n: p.n_visits })}</span>
                </a>
              );
            })}
          </div>
        </section>
      )}

      {!q && (
        <section className="home-sec" aria-labelledby="h-profiles">
          <h2 id="h-profiles">{h("profiles")}</h2>
          {!profiles ? (
            <p className="home-wait" role="status"><span className="loading-line" />{fill(h("picking"), { n: pool })}</p>
          ) : (
            <div className="profile-grid">
              {PROFILE_ORDER.map((k) => {
                const p = profiles[k];
                if (!p) return null;
                const f = forecasts.get(`${p.id}:${lang}`);
                return (
                  <a key={k} className="pc" href={`#p/${p.id}`} aria-label={`${h(k)}: ${fill(h("openPatient"), { id: p.id })}`}>
                    <Thumb f={f} />
                    <div className="pc-body">
                      <h3>{h(k)}</h3>
                      <p className="pc-sub">{p.id} · {h(onsetKey(p.onset))} · {fill(h("visitsN"), { n: p.visits.length })}</p>
                      <p className="pc-why">{h(`${k}Why` as HomeKey)}</p>
                    </div>
                    <dl className="pc-stats">
                      <div><dt>{t("actBefore")}</dt><dd>{act(f)}</dd></div>
                      <div><dt>ALSFRS-R</dt><dd>{p.total}<small>/48</small></dd></div>
                      <div><dt>{fill(h("pointsMonth"), { n: "" }).trim()}</dt><dd>{p.slope.toLocaleString(localeOf(lang), { maximumFractionDigits: 1 })}</dd></div>
                    </dl>
                  </a>
                );
              })}
            </div>
          )}
          <p className="foot">{h("noHealthy")}</p>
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
