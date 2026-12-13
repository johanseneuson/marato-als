"""Plain-language notes from a forecast: one for the clinician, a gentler one for the patient and family.

Languages: en, es, ca. Fixed templates filled only with numbers from the forecast itself, so no note can state a
number the forecast does not contain.
"""
from __future__ import annotations

import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
LANGS = ("en", "es", "ca")
MONTH = 30.44

T = {
    "en": {
        "nutrition": "Nutritional threshold", "niv": "NIV criteria", "met": "already met",
        "median": "median {m} (80% range {a} to {b})", "first": "Breathing criteria first: {p}%.",
        "act": "Suggested window to act: within {t}.", "act_now": "Suggested window to act: now.",
        "driver": "Main change since the last visit: {d} ({n} days {dir}).", "sooner": "sooner", "later": "later",
        "note": "Research prototype: proxy outcomes, not a clinical recommendation.",
        "months": "{n} months", "month1": "1 month", "under1": "under a month",
        "fam_met": "Some of the signs the care team watches for are already present. This is a good moment to talk "
                   "with them about support for eating and breathing.",
        "fam_soon": "Changes in {what} may come in the next few months.",
        "fam_mid": "Changes in {what} may come within about a year or two.",
        "fam_late": "We will look at this again at the next visit.",
        "eat": "eating and swallowing", "breathe": "breathing",
        "fam_end": "Every person is different and this estimate is updated at each visit. Talking about options "
                   "early, such as a feeding tube or a breathing mask, keeps choices open.",
        "features": {"q3_swallowing": "swallowing score", "weight_kg": "weight", "fvc_pct_pred": "FVC",
                     "respiratory": "respiratory subscore", "alsfrs_total": "ALSFRS-R total"},
    },
    "es": {
        "nutrition": "Umbral nutricional", "niv": "Criterios de VNI", "met": "ya alcanzado",
        "median": "mediana {m} (rango del 80%: {a} a {b})", "first": "Probabilidad de que la respiración vaya primero: {p}%.",
        "act": "Ventana sugerida para actuar: en los próximos {t}.", "act_now": "Ventana sugerida para actuar: ahora.",
        "driver": "Cambio principal desde la última visita: {d} ({n} días {dir}).", "sooner": "antes", "later": "después",
        "note": "Prototipo de investigación: eventos aproximados, no es una recomendación clínica.",
        "months": "{n} meses", "month1": "1 mes", "under1": "menos de un mes",
        "fam_met": "Algunas de las señales que vigila el equipo ya están presentes. Es un buen momento para hablar "
                   "con ellos sobre apoyo para comer y respirar.",
        "fam_soon": "Pueden aparecer cambios en {what} en los próximos meses.",
        "fam_mid": "Pueden aparecer cambios en {what} en un plazo de uno o dos años.",
        "fam_late": "Lo volveremos a revisar en la próxima visita.",
        "eat": "la alimentación y la deglución", "breathe": "la respiración",
        "fam_end": "Cada persona es diferente y esta estimación se actualiza en cada visita. Hablar pronto de las "
                   "opciones, como una sonda de alimentación o una mascarilla para respirar, mantiene abiertas las decisiones.",
        "features": {"q3_swallowing": "puntuación de deglución", "weight_kg": "peso", "fvc_pct_pred": "CVF",
                     "respiratory": "subpuntuación respiratoria", "alsfrs_total": "ALSFRS-R total"},
    },
    "ca": {
        "nutrition": "Llindar nutricional", "niv": "Criteris de VNI", "met": "ja assolit",
        "median": "mediana {m} (interval del 80%: {a} a {b})", "first": "Probabilitat que la respiració vagi primer: {p}%.",
        "act": "Finestra suggerida per actuar: en els propers {t}.", "act_now": "Finestra suggerida per actuar: ara.",
        "driver": "Canvi principal des de l'última visita: {d} ({n} dies {dir}).", "sooner": "abans", "later": "després",
        "note": "Prototip de recerca: esdeveniments aproximats, no és una recomanació clínica.",
        "months": "{n} mesos", "month1": "1 mes", "under1": "menys d'un mes",
        "fam_met": "Alguns dels senyals que vigila l'equip ja hi són. És un bon moment per parlar-ne amb ells i "
                   "demanar suport per menjar i respirar.",
        "fam_soon": "Poden aparèixer canvis en {what} en els propers mesos.",
        "fam_mid": "Poden aparèixer canvis en {what} en un termini d'un o dos anys.",
        "fam_late": "Ho tornarem a revisar a la propera visita.",
        "eat": "l'alimentació i la deglució", "breathe": "la respiració",
        "fam_end": "Cada persona és diferent i aquesta estimació s'actualitza a cada visita. Parlar aviat de les "
                   "opcions, com una sonda d'alimentació o una mascareta per respirar, manté obertes les decisions.",
        "features": {"q3_swallowing": "puntuació de deglució", "weight_kg": "pes", "fvc_pct_pred": "CVF",
                     "respiratory": "subpuntuació respiratòria", "alsfrs_total": "ALSFRS-R total"},
    },
}


def _met(f: dict) -> bool:
    return f["median_days"] == 0 and f["p90_days"] == 0


def _months(days: float, t: dict) -> str:
    n = round(days / MONTH)
    return t["under1"] if n < 1 else t["month1"] if n == 1 else t["months"].format(n=n)


def facts(forecast: dict, lang: str = "en") -> list[str]:
    """Every statement (and so every number) a note may use, in the requested language."""
    t = T[lang]
    out = []
    for key in ("nutrition", "niv"):
        f = forecast[key]
        out.append(f"{t[key]}: {t['met']}." if _met(f) else f"{t[key]}: " + t["median"].format(
            m=_months(f["median_days"], t), a=_months(f["p10_days"], t), b=_months(f["p90_days"], t)) + ".")
    if not (_met(forecast["nutrition"]) or _met(forecast["niv"])):
        out.append(t["first"].format(p=round(100 * forecast["p_resp_first"])))
    act = forecast.get("act_before_day")
    if act is not None:
        out.append(t["act_now"] if act <= 0 else t["act"].format(t=_months(act, t)))
    drivers = [d for d in forecast.get("drivers", []) if d.get("effect_days")]
    if drivers:
        d = max(drivers, key=lambda d: abs(d["effect_days"]))
        out.append(t["driver"].format(d=t["features"].get(d["feature"], d["feature"]), n=abs(round(d["effect_days"])),
                                      dir=t["sooner"] if d["effect_days"] < 0 else t["later"]))
    return out


def template(forecast: dict, lang: str = "en") -> dict:
    t = T[lang]
    clinician = " ".join(facts(forecast, lang)) + " " + t["note"]
    n, r = forecast["nutrition"], forecast["niv"]
    if _met(n) or _met(r):
        family = t["fam_met"]
    else:
        soonest = min(n["median_days"], r["median_days"])
        what = t["eat"] if n["median_days"] <= r["median_days"] else t["breathe"]
        family = (t["fam_soon"] if soonest <= 270 else t["fam_mid"] if soonest <= 730 else t["fam_late"]).format(what=what)
        family += " " + t["fam_end"]
    return {"summary_clinician": clinician, "summary_family": family}


_NUMBER = re.compile(r"\d+(?:[.,]\d+)?")


def numbers(text: str) -> set[float]:
    return {float(x.replace(",", ".")) for x in _NUMBER.findall(text)}


def grounded(text: str, allowed: list[str]) -> bool:
    """True if every number in text also appears in the allowed statements."""
    return numbers(text) <= numbers(" ".join(allowed))
