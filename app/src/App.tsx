import { useCallback, useEffect, useState } from "react";
import { getPatients } from "./api";
import HeaderLang from "./components/HeaderLang";
import ModelCard from "./components/ModelCard";
import CohortView from "./cohort/CohortView";
import { useCohortT } from "./cohort/strings";
import { useT } from "./i18n";
import PatientView from "./components/PatientView";
import type { PatientRow } from "./types";

export default function App() {
  const [patients, setPatients] = useState<PatientRow[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [offline, setOffline] = useState(false);
  const [open, setOpen] = useState(false); // patient list drawer on phones
  const [view, setView] = useState<"patient" | "model" | "cohort">("patient");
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

  return (
    <div className="shell">
      <nav className={`sidebar${open ? " open" : ""}`}>
        <div className="sidebar-top">
          <div className="brand">ALS Compass<small>{t("tagline")}</small><HeaderLang /></div>
          <button type="button" className="drawer-toggle" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
            {selected ?? t("patients")} {open ? "▴" : "▾"}
          </button>
        </div>
        <div className="drawer">
        <button type="button" className={`model-link${view === "cohort" ? " on" : ""}`} onClick={() => { setView("cohort"); setOpen(false); }}>{tc("nav")}</button>
        <button type="button" className={`model-link${view === "model" ? " on" : ""}`} onClick={() => { setView("model"); setOpen(false); }}>
          {t("modelValidation")}
        </button>
        <input type="search" placeholder={t("findPatient")} aria-label={t("findPatient")} value={query}
          onChange={(e) => setQuery(e.target.value)} />
        <ul>
          {matches.slice(0, 60).map((p) => (
            <li key={p.patient_id}>
              <button className={view === "patient" && p.patient_id === selected ? "on" : ""}
                onClick={() => { setSelected(p.patient_id); setView("patient"); setOpen(false); }}>
                <span>{p.patient_id}</span>
                <small>{p.onset} · {p.n_visits} {t("visits")}</small>
              </button>
            </li>
          ))}
        </ul>
        {matches.length > 60 && <p className="muted small">{matches.length - 60} {t("moreSearch")}</p>}
        </div>
        {offline && <p className="offline">{t("offline")}</p>}
      </nav>
      <main>
        {view === "cohort" ? <CohortView patients={patients} onOpen={(id) => { setSelected(id); setView("patient"); }} />
          : view === "model" ? <ModelCard />
          : selected ? <PatientView key={selected} id={selected} onOffline={onOffline} /> : <p>{t("loading")}</p>}
      </main>
    </div>
  );
}
