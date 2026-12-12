import { useCallback, useEffect, useState } from "react";
import { getPatients } from "./api";
import HeaderLang from "./components/HeaderLang";
import ModelCard from "./components/ModelCard";
import HowPage from "./explainer/HowPage";
import { useT } from "./i18n";
import PatientView from "./components/PatientView";
import type { PatientRow } from "./types";

function initialView(): "patient" | "model" | "how" {
  return window.location.pathname === "/how" ? "how" : "patient";
}

export default function App() {
  const [patients, setPatients] = useState<PatientRow[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [offline, setOffline] = useState(false);
  const [open, setOpen] = useState(false); // patient list drawer on phones
  const [view, setView] = useState<"patient" | "model" | "how">(initialView);
  const t = useT();
  const onOffline = useCallback((value: boolean) => setOffline(value), []);

  const navigate = useCallback((next: "patient" | "model" | "how") => {
    setView(next);
    const targetPath = next === "how" ? "/how" : "/";
    if (window.location.pathname !== targetPath) {
      window.history.pushState(null, "", targetPath);
    }
  }, []);

  useEffect(() => {
    const onPop = () => setView(initialView());
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  useEffect(() => {
    getPatients().then(({ data, offline }) => {
      setPatients(data);
      setOffline(offline);
      setSelected(data[0]?.patient_id ?? null);
    });
  }, []);

  if (view === "how") {
    return <HowPage onBack={() => navigate("patient")} />;
  }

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
        <button type="button" className={`model-link${view === "model" ? " on" : ""}`} onClick={() => { navigate("model"); setOpen(false); }}>
          {t("modelValidation")}
        </button>
        <button type="button" className="model-link" onClick={() => { navigate("how"); setOpen(false); }}>
          How it works (/how)
        </button>
        <input type="search" placeholder={t("findPatient")} aria-label={t("findPatient")} value={query}
          onChange={(e) => setQuery(e.target.value)} />
        <ul>
          {matches.slice(0, 60).map((p) => (
            <li key={p.patient_id}>
              <button className={view === "patient" && p.patient_id === selected ? "on" : ""}
                onClick={() => { setSelected(p.patient_id); navigate("patient"); setOpen(false); }}>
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
        {view === "model" ? <ModelCard />
          : selected ? <PatientView key={selected} id={selected} onOffline={onOffline} /> : <p>{t("loading")}</p>}
      </main>
    </div>
  );
}
