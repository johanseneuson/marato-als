import { useSyncExternalStore } from "react";
import { MONTH } from "./format";

// UI language. The API writes the clinician/family notes in the same language (POST /api/forecast?lang=...).
export type Lang = "en" | "es" | "ca";
export const LANGS: { code: Lang; label: string; name: string }[] = [
  { code: "ca", label: "CA", name: "Català" },
  { code: "es", label: "ES", name: "Español" },
  { code: "en", label: "EN", name: "English" },
];

const en = {
  tagline: "What comes first, and when",
  patients: "Patients",
  modelValidation: "Model validation",
  findPatient: "Find a patient",
  visits: "visits",
  moreSearch: "more: search by ID",
  offline: "Offline demo data (API not reachable)",
  loading: "Loading…",
  language: "Language",
  patient: "Patient",
  years: "years",
  onset: "onset",
  sinceOnset: "since onset",
  synthetic: "SYNTHETIC DATA",
  forecastUnavailable: "Forecast unavailable",
  whatChanged: "What changed since the last visit",
  sooner: "sooner",
  later: "later",
  days: "days",
  firstVisit: "First visit: nothing to compare with yet.",
  noChange: "No change that moves the forecast.",
  associations: "Model associations, not causes.",
  forNeurologist: "For the neurologist",
  forFamily: "For the patient and family",
  loading3d: "Loading 3D view…",
  measurementsUpTo: "Measurements up to visit",
  tableView: "Table view",
  disclaimer:
    "Research prototype, not a medical device. The events are proxies (weight loss or swallowing score; FVC or respiratory scores), not recorded gastrostomy or NIV dates.",
  model: "Model",
  forecastFrom: "Forecast from this visit",
  nutrition: "Nutrition threshold",
  niv: "Breathing support (NIV) criteria",
  alreadyMet: "Already met",
  median: "median",
  range80: "80% range",
  to: "to",
  actBefore: "Act before",
  now: "Now",
  actChance: "25% chance that either has happened",
  criterionMet: "a criterion is already met",
  respFirst: "Breathing criteria first",
  nutFirst: "Nutrition threshold first",
  mo: "mo",
  necksenseTitle: "NeckSense: 60-second neck test",
  necksenseSub: "Webcam head tracking on a phone or laptop. Demo readings come from team members or the synthetic fixture, never from patients.",
  openNecksense: "Open NeckSense ↗",
  listening: "● Listening",
  listen: "Listen for a test",
  apiDown: "API not reachable: live readings need the API running (python -m api.main).",
  waitingFor: "Waiting for a reading for patient",
  checkingEvery: "Checking every",
  noNeckTest: "No neck test on the latest visit yet. Open NeckSense, do the test, press “Send”.",
  lastReading: "Last reading received at",
  recomputed: "forecast recomputed",
  sensorNote:
    "The forecast model is trained on PRO-ACT, which has no sensor data, so neck features are shown next to the forecast but do not change its numbers yet.",
  newReading: "New sensor reading ✓",
  peakSpeed: "Peak turn speed",
  smoothness: "Smoothness (LDLJ)",
  wobble: "Off-axis wobble",
  headHeld: "Head held up",
};
export type Key = keyof typeof en;

const es: Record<Key, string> = {
  tagline: "Qué llega primero, y cuándo",
  patients: "Pacientes",
  modelValidation: "Validación del modelo",
  findPatient: "Buscar paciente",
  visits: "visitas",
  moreSearch: "más: busca por ID",
  offline: "Datos de demo sin conexión (API no disponible)",
  loading: "Cargando…",
  language: "Idioma",
  patient: "Paciente",
  years: "años",
  onset: "inicio",
  sinceOnset: "desde el inicio",
  synthetic: "DATOS SINTÉTICOS",
  forecastUnavailable: "Previsión no disponible",
  whatChanged: "Qué ha cambiado desde la última visita",
  sooner: "antes",
  later: "después",
  days: "días",
  firstVisit: "Primera visita: aún no hay nada con qué comparar.",
  noChange: "Ningún cambio que mueva la previsión.",
  associations: "Asociaciones del modelo, no causas.",
  forNeurologist: "Para el neurólogo",
  forFamily: "Para el paciente y la familia",
  loading3d: "Cargando vista 3D…",
  measurementsUpTo: "Mediciones hasta la visita",
  tableView: "Ver como tabla",
  disclaimer:
    "Prototipo de investigación, no es un producto sanitario. Los eventos son aproximaciones (pérdida de peso o puntuación de deglución; FVC o puntuaciones respiratorias), no fechas registradas de gastrostomía o VNI.",
  model: "Modelo",
  forecastFrom: "Previsión desde esta visita",
  nutrition: "Umbral nutricional",
  niv: "Criterios de soporte respiratorio (VNI)",
  alreadyMet: "Ya cumplido",
  median: "mediana",
  range80: "rango del 80%",
  to: "a",
  actBefore: "Actuar antes de",
  now: "Ahora",
  actChance: "25% de probabilidad de que haya ocurrido alguno",
  criterionMet: "ya se cumple un criterio",
  respFirst: "Primero criterios respiratorios",
  nutFirst: "Primero umbral nutricional",
  mo: "m",
  necksenseTitle: "NeckSense: prueba de cuello de 60 segundos",
  necksenseSub: "Seguimiento de la cabeza con la cámara de un móvil o portátil. Las lecturas de la demo son de miembros del equipo o del ejemplo sintético, nunca de pacientes.",
  openNecksense: "Abrir NeckSense ↗",
  listening: "● Escuchando",
  listen: "Esperar una prueba",
  apiDown: "API no disponible: las lecturas en directo necesitan la API en marcha (python -m api.main).",
  waitingFor: "Esperando una lectura del paciente",
  checkingEvery: "Comprobando cada",
  noNeckTest: "Aún no hay prueba de cuello en la última visita. Abre NeckSense, haz la prueba y pulsa «Enviar».",
  lastReading: "Última lectura recibida a las",
  recomputed: "previsión recalculada",
  sensorNote:
    "El modelo de previsión se entrena con PRO-ACT, que no tiene datos de sensores: las medidas del cuello se muestran junto a la previsión pero todavía no cambian sus cifras.",
  newReading: "Nueva lectura del sensor ✓",
  peakSpeed: "Velocidad máxima de giro",
  smoothness: "Suavidad (LDLJ)",
  wobble: "Oscilación fuera del eje",
  headHeld: "Cabeza sostenida",
};

const ca: Record<Key, string> = {
  tagline: "Què arriba primer, i quan",
  patients: "Pacients",
  modelValidation: "Validació del model",
  findPatient: "Cerca un pacient",
  visits: "visites",
  moreSearch: "més: cerca per ID",
  offline: "Dades de demo sense connexió (API no disponible)",
  loading: "Carregant…",
  language: "Idioma",
  patient: "Pacient",
  years: "anys",
  onset: "inici",
  sinceOnset: "des de l'inici",
  synthetic: "DADES SINTÈTIQUES",
  forecastUnavailable: "Previsió no disponible",
  whatChanged: "Què ha canviat des de l'última visita",
  sooner: "abans",
  later: "després",
  days: "dies",
  firstVisit: "Primera visita: encara no hi ha res per comparar.",
  noChange: "Cap canvi que mogui la previsió.",
  associations: "Associacions del model, no causes.",
  forNeurologist: "Per al neuròleg",
  forFamily: "Per al pacient i la família",
  loading3d: "Carregant la vista 3D…",
  measurementsUpTo: "Mesures fins a la visita",
  tableView: "Veure com a taula",
  disclaimer:
    "Prototip de recerca, no és un producte sanitari. Els esdeveniments són aproximacions (pèrdua de pes o puntuació de deglució; FVC o puntuacions respiratòries), no dates registrades de gastrostomia o VNI.",
  model: "Model",
  forecastFrom: "Previsió des d'aquesta visita",
  nutrition: "Llindar nutricional",
  niv: "Criteris de suport respiratori (VNI)",
  alreadyMet: "Ja assolit",
  median: "mediana",
  range80: "interval del 80%",
  to: "a",
  actBefore: "Actuar abans de",
  now: "Ara",
  actChance: "25% de probabilitat que n'hagi passat algun",
  criterionMet: "ja es compleix un criteri",
  respFirst: "Primer criteris respiratoris",
  nutFirst: "Primer llindar nutricional",
  mo: "m",
  necksenseTitle: "NeckSense: prova de coll de 60 segons",
  necksenseSub: "Seguiment del cap amb la càmera d'un mòbil o portàtil. Les lectures de la demo són de membres de l'equip o de l'exemple sintètic, mai de pacients.",
  openNecksense: "Obre NeckSense ↗",
  listening: "● Escoltant",
  listen: "Espera una prova",
  apiDown: "API no disponible: les lectures en directe necessiten l'API en marxa (python -m api.main).",
  waitingFor: "Esperant una lectura del pacient",
  checkingEvery: "Comprovant cada",
  noNeckTest: "Encara no hi ha prova de coll a l'última visita. Obre NeckSense, fes la prova i prem «Envia».",
  lastReading: "Última lectura rebuda a les",
  recomputed: "previsió recalculada",
  sensorNote:
    "El model de previsió s'entrena amb PRO-ACT, que no té dades de sensors: les mesures del coll es mostren al costat de la previsió però encara no en canvien les xifres.",
  newReading: "Nova lectura del sensor ✓",
  peakSpeed: "Velocitat màxima de gir",
  smoothness: "Suavitat (LDLJ)",
  wobble: "Oscil·lació fora de l'eix",
  headHeld: "Cap aguantat",
};

const STRINGS: Record<Lang, Record<Key, string>> = { en, es, ca };
const STORE = "als_lang";

const initial = (): Lang => {
  const saved = typeof localStorage === "undefined" ? null : localStorage.getItem(STORE);
  if (saved === "en" || saved === "es" || saved === "ca") return saved;
  const nav = typeof navigator === "undefined" ? "" : navigator.language.slice(0, 2);
  return nav === "ca" || nav === "es" ? nav : "en";
};

let current: Lang = initial();
const listeners = new Set<() => void>();
if (typeof document !== "undefined") document.documentElement.lang = current;

export function setLang(lang: Lang) {
  if (lang === current) return;
  current = lang;
  localStorage.setItem(STORE, lang);
  document.documentElement.lang = lang;
  listeners.forEach((l) => l());
}

export const getLang = () => current;

const subscribe = (l: () => void) => { listeners.add(l); return () => void listeners.delete(l); };

export function useLang(): Lang {
  return useSyncExternalStore(subscribe, getLang, getLang);
}

/** `const t = useT(); t("patients")` — re-renders when the language changes. */
export function useT() {
  const lang = useLang();
  return (key: Key) => STRINGS[lang][key];
}

/** Months, in the current language's short unit ("4 mo", "4 m"). */
export function monthsIn(lang: Lang, days: number) {
  const m = days / MONTH;
  const unit = STRINGS[lang].mo;
  return m < 1 ? `<1 ${unit}` : `${Math.round(m)} ${unit}`;
}
