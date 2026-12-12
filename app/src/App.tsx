import { useCallback, useEffect, useState } from "react";
import { getPatients } from "./api";
import ModelCard from "./components/ModelCard";
import PatientView from "./components/PatientView";
import type { PatientRow } from "./types";

export default function App() {
  const [patients, setPatients] = useState<PatientRow[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [offline, setOffline] = useState(false);
  const [open, setOpen] = useState(false); // patient list drawer on phones
  const [view, setView] = useState<"patient" | "model">("patient");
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
          <div className="brand">ALS Compass<small>What comes first, and when</small></div>
          <button type="button" className="drawer-toggle" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
            {selected ?? "Patients"} {open ? "▴" : "▾"}
          </button>
        </div>
        <div className="drawer">
        <button type="button" className={`model-link${view === "model" ? " on" : ""}`} onClick={() => { setView("model"); setOpen(false); }}>
          Model validation
        </button>
        <input type="search" placeholder="Find a patient" aria-label="Find a patient" value={query}
          onChange={(e) => setQuery(e.target.value)} />
        <ul>
          {matches.slice(0, 60).map((p) => (
            <li key={p.patient_id}>
              <button className={view === "patient" && p.patient_id === selected ? "on" : ""}
                onClick={() => { setSelected(p.patient_id); setView("patient"); setOpen(false); }}>
                <span>{p.patient_id}</span>
                <small>{p.onset} · {p.n_visits} visits</small>
              </button>
            </li>
          ))}
        </ul>
        {matches.length > 60 && <p className="muted small">{matches.length - 60} more: search by ID</p>}
        </div>
        {offline && <p className="offline">Offline demo data (API not reachable)</p>}
      </nav>
      <main>
        {view === "model" ? <ModelCard />
          : selected ? <PatientView key={selected} id={selected} onOffline={onOffline} /> : <p>Loading…</p>}
      </main>
    </div>
  );
}
