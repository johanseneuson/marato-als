import { useCallback, useEffect, useState } from "react";
import { flushSync } from "react-dom";
import { getPatients } from "./api";
import CohortView from "./cohort/CohortView";
import { useCohortT } from "./cohort/strings";
import BrandMark from "./components/BrandMark";
import HeaderLang from "./components/HeaderLang";
import ModelCard from "./components/ModelCard";
import PatientView, { type PatientTab } from "./components/PatientView";
import "./home/home.css";
import PatientsHome, { profileOf, rememberPatient } from "./home/PatientsHome";
import Splash from "./home/Splash";
import { useHomeT } from "./home/strings";
import { fill, useT } from "./i18n";
import type { PatientRow } from "./types";

// One site, routed by the hash:
//   ""                 the opening animation (the firing neuron), which moves on to the patients by itself
//   #pacients          the patients: demo profiles and the whole cohort
//   #p/S0001[/sensors] one patient: forecast and measurements, or sensors and 3D
//   #consulta, #model  clinic triage and model validation
type Route =
  | { view: "splash" }
  | { view: "home" }
  | { view: "cohort" }
  | { view: "model" }
  | { view: "patient"; id: string; tab: PatientTab };

function parse(hash: string): Route {
  const h = decodeURIComponent(hash.replace(/^#/, ""));
  if (!h) return { view: "splash" };
  if (h === "consulta") return { view: "cohort" };
  if (h === "model") return { view: "model" };
  const m = h.match(/^p\/([^/]+)(?:\/(sensors))?$/);
  if (m) return { view: "patient", id: m[1], tab: m[2] ? "sensors" : "overview" };
  return { view: "home" }; // #pacients, the old #tauler and anything unknown
}

function useRoute() {
  const [route, setRoute] = useState<Route>(() => parse(window.location.hash));
  useEffect(() => {
    const onHash = () => {
      const next = parse(window.location.hash);
      const go = () => { flushSync(() => setRoute(next)); window.scrollTo(0, 0); };
      // Leaving the opening animation: the neuron canvas shrinks into the brand mark of the top bar.
      const doc = document as Document & { startViewTransition?: (cb: () => void) => unknown };
      const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (route.view === "splash" && doc.startViewTransition && !calm) doc.startViewTransition(go);
      else go();
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, [route.view]);
  return route;
}

export default function App() {
  const route = useRoute();
  const leaveSplash = useCallback(() => window.location.replace("#pacients"), []);
  if (route.view === "splash") return <Splash onDone={leaveSplash} />;
  return <Shell route={route} />;
}

function Shell({ route }: { route: Exclude<Route, { view: "splash" }> }) {
  const [patients, setPatients] = useState<PatientRow[]>([]);
  const [offline, setOffline] = useState(false);
  const t = useT();
  const tc = useCohortT();
  const h = useHomeT();
  const onOffline = useCallback((value: boolean) => setOffline(value), []);

  useEffect(() => {
    getPatients().then(({ data, offline }) => {
      setPatients(data);
      setOffline(offline);
    });
  }, []);

  const inPatients = route.view === "home" || route.view === "patient";

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-single">
          <a className="brand" href="#pacients" aria-label={`ALS Compass, ${h("patients")}`}>
            <BrandMark />
            <span className="brand-text">ALS Compass</span>
          </a>
          <nav className="topbar-tabs" aria-label="ALS Compass">
            <a href="#pacients" className={inPatients ? "on" : ""} aria-current={inPatients ? "page" : undefined}>
              {h("patients")}
            </a>
            <a href="#consulta" className={route.view === "cohort" ? "on" : ""} aria-current={route.view === "cohort" ? "page" : undefined}>
              {tc("nav")} <span className="tab-count">{patients.length || ""}</span>
            </a>
            <a href="#model" className={route.view === "model" ? "on" : ""} aria-current={route.view === "model" ? "page" : undefined}>
              {t("modelValidation")}
            </a>
          </nav>
          <div className="topbar-right">
            {offline && <span className="offline-pill" title={t("offline")}>Offline</span>}
            <HeaderLang />
          </div>
        </div>
      </header>

      <main className="workspace">
        {route.view === "home" ? (
          <PatientsHome patients={patients} />
        ) : route.view === "cohort" ? (
          <CohortView patients={patients} onOpen={(id) => { window.location.hash = `p/${id}`; }} />
        ) : route.view === "model" ? (
          <ModelCard />
        ) : (
          <PatientPage key={route.id} id={route.id} tab={route.tab} row={patients.find((p) => p.patient_id === route.id)}
            onOffline={onOffline} />
        )}
      </main>
    </div>
  );
}

function PatientPage({ id, tab, row, onOffline }: { id: string; tab: PatientTab; row?: PatientRow; onOffline: (v: boolean) => void }) {
  const h = useHomeT();
  useEffect(() => rememberPatient(id), [id]);
  const profile = profileOf(id);
  const onset = row?.onset === "bulbar" ? h("onset_bulbar") : row?.onset === "spinal" ? h("onset_spinal") : null;
  return (
    <>
      <div className="pp-head">
        <div>
          <nav className="pp-crumb" aria-label="breadcrumb">
            <a href="#pacients">{h("patients")}</a>
            <span aria-hidden="true">/</span>
            <span aria-current="page">{id}</span>
          </nav>
          <h1>{profile ? h(profile) : id}</h1>
          <p className="pp-sub">
            {[profile ? id : null, onset, row ? fill(h("visitsN"), { n: row.n_visits }) : null].filter(Boolean).join(" · ")}
          </p>
        </div>
        <nav className="seg pp-tabs" aria-label={id}>
          <a href={`#p/${id}`} className={tab === "overview" ? "on" : ""} aria-current={tab === "overview" ? "page" : undefined}>
            {h("overview")}
          </a>
          <a href={`#p/${id}/sensors`} className={tab === "sensors" ? "on" : ""} aria-current={tab === "sensors" ? "page" : undefined}>
            {h("sensors")}
          </a>
        </nav>
      </div>
      <PatientView id={id} tab={tab} onOffline={onOffline} />
    </>
  );
}
