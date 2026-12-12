import { useCallback, useEffect, useRef, useState } from "react";
import { getPatients } from "./api";
import CohortView from "./cohort/CohortView";
import { useCohortT } from "./cohort/strings";
import HeaderLang from "./components/HeaderLang";
import ModelCard from "./components/ModelCard";
import PatientView, { type PatientTab } from "./components/PatientView";
import { useT } from "./i18n";
import type { PatientRow } from "./types";

type TopTab = PatientTab | "cohort" | "model";

export default function App() {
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
          <nav className="topbar-tabs" aria-label="Workspace views">
            <button type="button" className={tab === "forecast" ? "on" : ""} onClick={() => setTab("forecast")}>
              Forecast
            </button>
            <button type="button" className={tab === "measurements" ? "on" : ""} onClick={() => setTab("measurements")}>
              Measurements
            </button>
            <button type="button" className={tab === "sensors" ? "on" : ""} onClick={() => setTab("sensors")}>
              Sensors &amp; 3D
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
                <span className="pmenu-caret">▾</span>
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
            {offline && <span className="offline-pill">Offline</span>}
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
          <p className="muted">{t("loading")}</p>
        )}
      </main>
    </div>
  );
}
