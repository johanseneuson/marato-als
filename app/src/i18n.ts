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
  patients: "Patients",
  visits: "visits",
  offline: "Offline demo data (API not reachable)",
  loading: "Loading…",
  language: "Language",
  patient: "Patient",
  years: "years",
  onset: "onset",
  synthetic: "SYNTHETIC DATA",
  forecastUnavailable: "Forecast unavailable",
  sooner: "sooner",
  later: "later",
  days: "days",
  associations: "Model associations, not causes.",
  loading3d: "Loading 3D view…",
  tableView: "Table view",
  model: "Model",
  forecastFrom: "Forecast from this visit",
  nutrition: "Nutrition threshold",
  niv: "Breathing support (NIV) criteria",
  alreadyMet: "Already met",
  median: "median",
  to: "to",
  actBefore: "Act before",
  now: "Now",
  actChance: "25% chance that either has happened",
  criterionMet: "a criterion is already met",
  respFirst: "Breathing criteria first",
  mo: "mo",
  listen: "Listen for a test",
  peakSpeed: "Peak turn speed",
  smoothness: "Smoothness (LDLJ)",
  wobble: "Off-axis wobble",
  headHeld: "Head held up",
  turnGroup: "Left-right head movement",
  turnPeak: "Peak turn speed",
  turnSmooth: "Smoothness",
  turnWobble: "Off-axis wobble",
  voiceGroup: "Voice test (pa-ta-ka)",
  ddkRate: "Syllable rate",
  ddkIrreg: "Irregularity",
  replay: "▶ Replay",
  pause: "❚❚ Pause",
  visitN: "Visit {n}",
  monthN: "month {n}",
  visitNavAria: "Visit the forecast is made from",
  nutritionShort: "Nutrition",
  breathingShort: "Breathing",
  met: "met",
  bodyMapAt: "Body map at visit {n}",
  bodyFullAt: "Whole body at visit {n}",
  neckReplay: "Neck test replay",
  domBulbar: "Bulbar (speech, saliva, swallowing)",
  domFine: "Fine motor (writing, cutting, dressing)",
  domGross: "Gross motor (turning, walking, stairs)",
  domResp: "Respiratory (dyspnea, orthopnea, insufficiency)",
  domNeck: "Neck (Talaia test)",
  notScored: "not scored",
  wasN: "was {n}",
  noNeckAtVisit: "no test",
  neckPeak: "{v} °/s peak",
  firstTest: "first test",
  firstTestN: "first test {v}",
  fullFunction: "full function",
  lostFunction: "lost",
  thTest: "Test",
  thPeak: "Peak speed",
  thSmooth: "Smoothness",
  thOffPlane: "Off-plane",
  ghost: "(ghost)",
  play: "Play",
  and: "and",
  weightChangeTitle: "Weight change from baseline",
  weightThreshLabel: "−10% threshold",
  weightShort: "Weight",
  fvcTitle: "FVC, % of predicted",
  fvcThreshLabel: "50% NIV threshold",
  alsfrsTotalTitle: "ALSFRS-R total (0 to 48)",
  subscoresTitle: "Subscores (0 to 12)",
  bulbarShort: "Bulbar",
  respiratoryShort: "Respiratory",
  thVisit: "Visit",
  thDay: "Day",
  thWeightKg: "Weight (kg)",
  thFvcPct: "FVC %",
  firstVisitAxis: "first visit",
  monthWord: "month",
  notMeasured: "not measured",
};
export type Key = keyof typeof en;

const es: Record<Key, string> = {
  patients: "Pacientes",
  visits: "visitas",
  offline: "Datos de demo sin conexión (API no disponible)",
  loading: "Cargando…",
  language: "Idioma",
  patient: "Paciente",
  years: "años",
  onset: "inicio",
  synthetic: "DATOS SINTÉTICOS",
  forecastUnavailable: "Previsión no disponible",
  sooner: "antes",
  later: "después",
  days: "días",
  associations: "Asociaciones del modelo, no causas.",
  loading3d: "Cargando vista 3D…",
  tableView: "Ver como tabla",
  model: "Modelo",
  forecastFrom: "Previsión desde esta visita",
  nutrition: "Umbral nutricional",
  niv: "Criterios de soporte respiratorio (VNI)",
  alreadyMet: "Ya cumplido",
  median: "mediana",
  to: "a",
  actBefore: "Actuar antes de",
  now: "Ahora",
  actChance: "25% de probabilidad de que haya ocurrido alguno",
  criterionMet: "ya se cumple un criterio",
  respFirst: "Primero criterios respiratorios",
  mo: "m",
  listen: "Esperar una prueba",
  peakSpeed: "Velocidad máxima de giro",
  smoothness: "Suavidad (LDLJ)",
  wobble: "Oscilación fuera del eje",
  headHeld: "Cabeza sostenida",
  turnGroup: "Movimiento lateral de la cabeza",
  turnPeak: "Velocidad máxima de giro",
  turnSmooth: "Suavidad",
  turnWobble: "Oscilación fuera del eje",
  voiceGroup: "Prueba de voz (pa-ta-ka)",
  ddkRate: "Ritmo de sílabas",
  ddkIrreg: "Irregularidad",
  replay: "▶ Reproducir",
  pause: "❚❚ Pausa",
  visitN: "Visita {n}",
  monthN: "mes {n}",
  visitNavAria: "Visita desde la que se hace la previsión",
  nutritionShort: "Nutrición",
  breathingShort: "Respiración",
  met: "cumplido",
  bodyMapAt: "Mapa corporal en la visita {n}",
  bodyFullAt: "Cuerpo entero en la visita {n}",
  neckReplay: "Repetición de la prueba de cuello",
  domBulbar: "Bulbar (habla, salivación, deglución)",
  domFine: "Motricidad fina (escritura, cortar, vestirse)",
  domGross: "Motricidad gruesa (girarse, caminar, escaleras)",
  domResp: "Respiratorio (disnea, ortopnea, insuficiencia)",
  domNeck: "Cuello (prueba Talaia)",
  notScored: "sin puntuar",
  wasN: "antes {n}",
  noNeckAtVisit: "sin prueba",
  neckPeak: "{v} °/s máx.",
  firstTest: "primera prueba",
  firstTestN: "primera prueba {v}",
  fullFunction: "función completa",
  lostFunction: "perdida",
  thTest: "Prueba",
  thPeak: "Velocidad máx.",
  thSmooth: "Suavidad",
  thOffPlane: "Fuera del plano",
  ghost: "(fantasma)",
  play: "Reproducir",
  and: "y",
  weightChangeTitle: "Cambio de peso respecto al inicio",
  weightThreshLabel: "umbral de −10%",
  weightShort: "Peso",
  fvcTitle: "CVF, % del valor predicho",
  fvcThreshLabel: "umbral VNI del 50%",
  alsfrsTotalTitle: "ALSFRS-R total (0 a 48)",
  subscoresTitle: "Subpuntuaciones (0 a 12)",
  bulbarShort: "Bulbar",
  respiratoryShort: "Respiratorio",
  thVisit: "Visita",
  thDay: "Día",
  thWeightKg: "Peso (kg)",
  thFvcPct: "CVF %",
  firstVisitAxis: "primera visita",
  monthWord: "mes",
  notMeasured: "no medido",
};

const ca: Record<Key, string> = {
  patients: "Pacients",
  visits: "visites",
  offline: "Dades de demo sense connexió (API no disponible)",
  loading: "Carregant…",
  language: "Idioma",
  patient: "Pacient",
  years: "anys",
  onset: "inici",
  synthetic: "DADES SINTÈTIQUES",
  forecastUnavailable: "Previsió no disponible",
  sooner: "abans",
  later: "després",
  days: "dies",
  associations: "Associacions del model, no causes.",
  loading3d: "Carregant la vista 3D…",
  tableView: "Veure com a taula",
  model: "Model",
  forecastFrom: "Previsió des d'aquesta visita",
  nutrition: "Llindar nutricional",
  niv: "Criteris de suport respiratori (VNI)",
  alreadyMet: "Ja assolit",
  median: "mediana",
  to: "a",
  actBefore: "Actuar abans de",
  now: "Ara",
  actChance: "25% de probabilitat que n'hagi passat algun",
  criterionMet: "ja es compleix un criteri",
  respFirst: "Primer criteris respiratoris",
  mo: "m",
  listen: "Espera una prova",
  peakSpeed: "Velocitat màxima de gir",
  smoothness: "Suavitat (LDLJ)",
  wobble: "Oscil·lació fora de l'eix",
  headHeld: "Cap aguantat",
  turnGroup: "Moviment lateral del cap",
  turnPeak: "Velocitat màxima de gir",
  turnSmooth: "Suavitat",
  turnWobble: "Oscil·lació fora de l'eix",
  voiceGroup: "Prova de veu (pa-ta-ka)",
  ddkRate: "Ritme de síl·labes",
  ddkIrreg: "Irregularitat",
  replay: "▶ Reprodueix",
  pause: "❚❚ Pausa",
  visitN: "Visita {n}",
  monthN: "mes {n}",
  visitNavAria: "Visita des de la qual es fa la previsió",
  nutritionShort: "Nutrició",
  breathingShort: "Respiració",
  met: "assolit",
  bodyMapAt: "Mapa corporal a la visita {n}",
  bodyFullAt: "Cos sencer a la visita {n}",
  neckReplay: "Repetició de la prova de coll",
  domBulbar: "Bulbar (parla, salivació, deglució)",
  domFine: "Motricitat fina (escriptura, tallar, vestir-se)",
  domGross: "Motricitat grossa (girar-se, caminar, escales)",
  domResp: "Respiratori (dispnea, ortopnea, insuficiència)",
  domNeck: "Coll (prova Talaia)",
  notScored: "sense puntuar",
  wasN: "abans {n}",
  noNeckAtVisit: "sense prova",
  neckPeak: "{v} °/s màx.",
  firstTest: "primera prova",
  firstTestN: "primera prova {v}",
  fullFunction: "funció completa",
  lostFunction: "perduda",
  thTest: "Prova",
  thPeak: "Velocitat màx.",
  thSmooth: "Suavitat",
  thOffPlane: "Fora del pla",
  ghost: "(fantasma)",
  play: "Reprodueix",
  and: "i",
  weightChangeTitle: "Canvi de pes respecte a l'inici",
  weightThreshLabel: "llindar de −10%",
  weightShort: "Pes",
  fvcTitle: "CVF, % del valor predit",
  fvcThreshLabel: "llindar VNI del 50%",
  alsfrsTotalTitle: "ALSFRS-R total (0 a 48)",
  subscoresTitle: "Subpuntuacions (0 a 12)",
  bulbarShort: "Bulbar",
  respiratoryShort: "Respiratori",
  thVisit: "Visita",
  thDay: "Dia",
  thWeightKg: "Pes (kg)",
  thFvcPct: "CVF %",
  firstVisitAxis: "primera visita",
  monthWord: "mes",
  notMeasured: "no mesurat",
};

const STRINGS: Record<Lang, Record<Key, string>> = { en, es, ca };
const STORE = "als_lang";

const initial = (): Lang => {
  const saved = typeof localStorage === "undefined" ? null : localStorage.getItem(STORE);
  if (saved === "en" || saved === "es" || saved === "ca") return saved;
  return "ca";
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

/** Fills {name} placeholders: fill(t("visitN"), { n: 2 }). */
export const fill = (text: string, vars: Record<string, string | number>) =>
  text.replace(/\{(\w+)\}/g, (all, k: string) => (k in vars ? String(vars[k]) : all));

/** Numbers with the language's thousands separator. */
export const localeOf = (lang: Lang) => ({ en: "en-GB", es: "es-ES", ca: "ca-ES" })[lang];

/** Months, in the current language's short unit ("4 mo", "4 m"). */
export function monthsIn(lang: Lang, days: number) {
  const m = days / MONTH;
  const unit = STRINGS[lang].mo;
  return m < 1 ? `<1 ${unit}` : `${Math.round(m)} ${unit}`;
}
