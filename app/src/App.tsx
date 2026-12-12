import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { getPatients } from "./api";
import CohortView from "./cohort/CohortView";
import { useCohortT } from "./cohort/strings";
import BrandMark from "./components/BrandMark";
import HeaderLang from "./components/HeaderLang";
import ModelCard from "./components/ModelCard";
import PatientView, { type PatientTab } from "./components/PatientView";
import { useT } from "./i18n";
import type { PatientRow } from "./types";

type TopTab = PatientTab | "cohort" | "model";

const Intro = lazy(() => import("./landing/Landing"));

// One site: the introduction (with the neuron) at "/", the dashboard at "#tauler". Links on the intro point
// at "#tauler"; the brand mark in the dashboard points back. The switch runs as a view transition, so the
// neuron on the intro shrinks into the brand mark.
const APP_HASH = "#tauler";
const viewOf = () => (window.location.hash === APP_HASH ? "app" : "intro");

function useView() {
  const [view, setView] = useState<"intro" | "app">(viewOf);
  useEffect(() => {
    const onHash = () => {
      const next = viewOf();
      if (next === view && next !== "intro") return;
      if (next === "intro" && window.location.hash && window.location.hash !== "#") return; // in-page anchors
      const go = () => { flushSync(() => setView(next)); window.scrollTo(0, 0); };
      const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const doc = document as Document & { startViewTransition?: (cb: () => void) => unknown };
      if (doc.startViewTransition && !calm) doc.startViewTransition(go);
      else go();
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, [view]);
  return view;
}

export default function App() {
  const view = useView();
  if (view === "intro") {
    return (
      <Suspense fallback={<span className="loading-line" role="status" aria-label="Loading" />}>
        <Intro embedded />
      </Suspense>
    );
  }
  return <Dashboard />;
}

function Dashboard() {
  const [patients, setPatients] = useState<PatientRow[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [offline, setOffline] = useState(false);
  const [tab, setTab] = useState<TopTab>("forecast");
  const menuRef = useRef<HTMLDetailsElement>(null);
  const t = useT();
  const tc = useCohortT();
  const onOffline = useCallback((value: boolean) => setOffline(value), []);

  useEffect(() => {
    getPatients().then(({ data, offline }) => {
      setPatients(data);
      setOffline(offline);
      setSelected(data[0]?.patient_id ?? null);
    });
  }, []);

  const matches = patients.filter((p) => p.patient_id.toLowerCase().includes(query.trim().toLowerCase()));

  const pickPatient = (id: string) => {
    setSelected(id);
    if (tab === "cohort" || tab === "model") setTab("forecast");
    if (menuRef.current) menuRef.current.open = false;
  };

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-single">
          <a className="brand" href="#" aria-label={`ALS Compass, ${t("intro")}`}>
            <BrandMark />
            <span className="brand-text">ALS Compass</span>
          </a>
          <nav className="topbar-tabs" aria-label="Workspace views">
            <button type="button" className={tab === "forecast" ? "on" : ""} onClick={() => setTab("forecast")}>
              {t("tabForecast")}
            </button>
            <button type="button" className={tab === "measurements" ? "on" : ""} onClick={() => setTab("measurements")}>
              {t("tabMeasurements")}
            </button>
            <button type="button" className={tab === "sensors" ? "on" : ""} onClick={() => setTab("sensors")}>
              {t("tabSensors")}
            </button>
            <button type="button" className={tab === "cohort" ? "on" : ""} onClick={() => setTab("cohort")}>
              {tc("nav")} <span className="tab-count">{patients.length}</span>
            </button>
            <button type="button" className={tab === "model" ? "on" : ""} onClick={() => setTab("model")}>
              {t("modelValidation")}
            </button>
          </nav>

          <div className="topbar-right">
            <details className="pmenu" ref={menuRef}>
              <summary aria-label={t("patients")}>
                <span>{selected ?? "—"}</span>
                <span className="pmenu-caret" aria-hidden="true" />
              </summary>
              <div className="pmenu-list pmenu-right">
                <div className="pmenu-search">
                  <input
                    type="search"
                    placeholder={t("findPatient")}
                    aria-label={t("findPatient")}
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                </div>
                <ul className="pmenu-items">
                  {matches.slice(0, 60).map((p) => (
                    <li key={p.patient_id}>
                      <button
                        type="button"
                        className={p.patient_id === selected ? "on" : ""}
                        onClick={() => pickPatient(p.patient_id)}
                      >
                        <span>{p.patient_id}</span>
                        <small>
                          {p.onset} · {p.n_visits} {t("visits")}
                        </small>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            </details>
            {offline && <span className="offline-pill" title={t("offline")}>Offline</span>}
            <HeaderLang />
          </div>
        </div>
      </header>

      <main className="workspace">
        {tab === "cohort" ? (
          <CohortView patients={patients} onOpen={pickPatient} />
        ) : tab === "model" ? (
          <ModelCard />
        ) : selected ? (
          <PatientView key={selected} id={selected} tab={tab} onOffline={onOffline} />
        ) : (
          <span className="loading-line" role="status" aria-label={t("loading")} />
        )}
      </main>
    </div>
  );
}
