import { type Lang, useLang } from "../i18n";

// Strings for the clinic triage view, kept next to it (app/src/i18n.ts holds the rest of the app).
const en = {
  nav: "Clinic view",
  title: "Clinic triage: who needs the conversation first",
  sub: "Every patient's forecast at their latest visit, sorted by the act-before date: the first day the risk of either the nutrition threshold or the breathing-support criteria passes 25%.",
  badge: "Synthetic patients",
  progress: "Forecasting {n} of {m} patients…",
  done: "{m} patients forecast.",
  offline: "API not reachable: every row uses the same bundled demo forecast.",
  met: "Criterion met",
  now: "Act now",
  lt3: "< 3 months",
  m3to6: "3–6 months",
  later: "Later",
  patient: "Patient",
  onset: "Onset",
  visits: "Visits",
  actBefore: "Act before",
  nutrition: "Nutrition (median)",
  niv: "NIV (median)",
  respFirst: "Breathing first",
  showAll: "Show all {m}",
  failed: "{n} forecasts failed (missing age or time since onset).",
  open: "Open patient {id}",
  limited: "First {n} patients of {m}.",
  loadAll: "Forecast all {m} (about {min} min)",
  hideMet: "Hide patients who already meet a criterion",
  note: "Research prototype. Medians are from the latest visit; open a patient for ranges and explanations.",
};
type Key = keyof typeof en;

const es: Record<Key, string> = {
  nav: "Vista de consulta",
  title: "Triaje de la consulta: quién necesita la conversación primero",
  sub: "La previsión de cada paciente en su última visita, ordenada por la fecha de actuar antes: el primer día en que el riesgo del umbral nutricional o de los criterios de soporte respiratorio supera el 25%.",
  badge: "Pacientes sintéticos",
  progress: "Calculando la previsión de {n} de {m} pacientes…",
  done: "Previsión de {m} pacientes.",
  offline: "API no disponible: todas las filas usan la misma previsión de demo incluida.",
  met: "Criterio cumplido",
  now: "Actuar ya",
  lt3: "< 3 meses",
  m3to6: "3–6 meses",
  later: "Más adelante",
  patient: "Paciente",
  onset: "Inicio",
  visits: "Visitas",
  actBefore: "Actuar antes de",
  nutrition: "Nutrición (mediana)",
  niv: "VNI (mediana)",
  respFirst: "Respiración primero",
  showAll: "Mostrar los {m}",
  failed: "{n} previsiones fallaron (falta la edad o el tiempo desde el inicio).",
  open: "Abrir paciente {id}",
  limited: "Primeros {n} pacientes de {m}.",
  loadAll: "Calcular los {m} (unos {min} min)",
  hideMet: "Ocultar pacientes que ya cumplen un criterio",
  note: "Prototipo de investigación. Las medianas son de la última visita; abre un paciente para ver rangos y explicaciones.",
};

const ca: Record<Key, string> = {
  nav: "Vista de consulta",
  title: "Triatge de la consulta: qui necessita la conversa primer",
  sub: "La previsió de cada pacient a la seva última visita, ordenada per la data d'actuar abans: el primer dia en què el risc del llindar nutricional o dels criteris de suport respiratori supera el 25%.",
  badge: "Pacients sintètics",
  progress: "Calculant la previsió de {n} de {m} pacients…",
  done: "Previsió de {m} pacients.",
  offline: "API no disponible: totes les files fan servir la mateixa previsió de demo inclosa.",
  met: "Criteri assolit",
  now: "Actuar ja",
  lt3: "< 3 mesos",
  m3to6: "3–6 mesos",
  later: "Més endavant",
  patient: "Pacient",
  onset: "Inici",
  visits: "Visites",
  actBefore: "Actuar abans de",
  nutrition: "Nutrició (mediana)",
  niv: "VNI (mediana)",
  respFirst: "Respiració primer",
  showAll: "Mostra'ls tots ({m})",
  failed: "{n} previsions han fallat (falta l'edat o el temps des de l'inici).",
  open: "Obre el pacient {id}",
  limited: "Primers {n} pacients de {m}.",
  loadAll: "Calcula'ls tots ({m}, uns {min} min)",
  hideMet: "Amaga els pacients que ja compleixen un criteri",
  note: "Prototip de recerca. Les medianes són de l'última visita; obre un pacient per veure intervals i explicacions.",
};

const STRINGS: Record<Lang, Record<Key, string>> = { en, es, ca };

export function useCohortT() {
  const lang = useLang();
  return (key: Key) => STRINGS[lang][key];
}
