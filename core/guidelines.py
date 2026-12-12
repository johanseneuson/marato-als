"""Guideline checklist for one visit: prompts to discuss, each tied to a quoted guideline.

Every line keeps three things apart so a clinician can check each one:
  measured   what the visit shows (no model involved)
  guideline  a verbatim quote from memory/LITERATURE.md, with its source
  estimate   the forecast, labelled as a research proxy that is not validated
Lines are prompts to discuss, never directives. `fired` says whether the line applies to this visit; the card shows
fired lines first. Quotes stay in English (their source language); titles and labels follow `lang`.
"""
from __future__ import annotations

MONTH = 30.44

QUOTES = {
    "ean_discuss": ("Discuss gastrostomy at an early stage, and at regular intervals as ALS progresses",
                    "EAN 2024 guideline (van Damme et al.)"),
    "aan_fvc": ("The risk of PEG placement increased when the FVC declined below 50% of predicted (Class III).",
                "AAN 2009 practice parameter (Miller et al.)"),
    "lizio_weight": ("insufficient nutrition indicated by weight loss exceeding 10%",
                     "Lizio et al. 2026, citing current guidelines"),
    "ean_niv": ("If there is respiratory insufficiency, perform the gastrostomy with the patient established on NIV.",
                "EAN 2024 guideline (van Damme et al.)"),
}

T = {
    "en": {
        "discuss_gastrostomy": "Consider discussing gastrostomy",
        "fvc_window": "Consider the FVC window for a safe gastrostomy",
        "weight_loss": "Consider a nutrition review",
        "niv_first": "Consider respiratory support before or with gastrostomy",
        "swallow": "swallowing score {v}/4", "weight": "weight {v:+.1f}% from baseline", "no_weight": "no weight baseline",
        "fvc": "FVC {v:.0f}% of predicted", "no_fvc": "no FVC recorded", "resp": "respiratory items {v}",
        "met": "proxy criterion already met", "median": "{what} proxy: median {m} (80% range {a} to {b})",
        "nutrition": "nutrition", "niv": "breathing (NIV)", "proxy": "research proxy, not validated",
        "months": "{n} months", "month1": "1 month", "under1": "under a month",
    },
    "es": {
        "discuss_gastrostomy": "Valorar hablar de la gastrostomía",
        "fvc_window": "Valorar la ventana de CVF para una gastrostomía segura",
        "weight_loss": "Valorar una revisión nutricional",
        "niv_first": "Valorar el soporte respiratorio antes o junto con la gastrostomía",
        "swallow": "deglución {v}/4", "weight": "peso {v:+.1f}% respecto al basal", "no_weight": "sin peso basal",
        "fvc": "CVF {v:.0f}% del teórico", "no_fvc": "sin CVF registrada", "resp": "ítems respiratorios {v}",
        "met": "criterio aproximado ya alcanzado", "median": "{what}: mediana {m} (rango del 80%: {a} a {b})",
        "nutrition": "nutrición", "niv": "respiración (VNI)", "proxy": "estimación de investigación, no validada",
        "months": "{n} meses", "month1": "1 mes", "under1": "menos de un mes",
    },
    "ca": {
        "discuss_gastrostomy": "Valorar parlar de la gastrostomia",
        "fvc_window": "Valorar la finestra de CVF per a una gastrostomia segura",
        "weight_loss": "Valorar una revisió nutricional",
        "niv_first": "Valorar el suport respiratori abans o amb la gastrostomia",
        "swallow": "deglució {v}/4", "weight": "pes {v:+.1f}% respecte al basal", "no_weight": "sense pes basal",
        "fvc": "CVF {v:.0f}% del teòric", "no_fvc": "sense CVF registrada", "resp": "ítems respiratoris {v}",
        "met": "criteri aproximat ja assolit", "median": "{what}: mediana {m} (interval del 80%: {a} a {b})",
        "nutrition": "nutrició", "niv": "respiració (VNI)", "proxy": "estimació de recerca, no validada",
        "months": "{n} mesos", "month1": "1 mes", "under1": "menys d'un mes",
    },
}
RESP_ITEMS = ("q10_dyspnea", "q11_orthopnea", "q12_resp_insufficiency")


def _met(f: dict) -> bool:
    return f.get("median_days") == 0 and f.get("p90_days") == 0


def _months(days: float, t: dict) -> str:
    n = round(days / MONTH)
    return t["under1"] if n < 1 else t["month1"] if n == 1 else t["months"].format(n=n)


def _estimate(f: dict, what: str, t: dict) -> str:
    if _met(f):
        return f"{t[what]}: {t['met']} ({t['proxy']})"
    return t["median"].format(what=t[what], m=_months(f["median_days"], t), a=_months(f["p10_days"], t),
                              b=_months(f["p90_days"], t)) + f" ({t['proxy']})"


def _line(rule: str, fired: bool, measured: list[str], quote: str, estimate: str, t: dict) -> dict:
    text, source = QUOTES[quote]
    return {"id": rule, "fired": bool(fired), "title": t[rule], "measured": "; ".join(measured),
            "guideline": {"quote": text, "source": source}, "estimate": estimate}


def checklist(forecast: dict, visit: dict, lang: str = "en") -> list[dict]:
    t = T.get(lang, T["en"])
    items = visit.get("alsfrs") or {}
    swallow, fvc = items.get("q3_swallowing"), visit.get("fvc_pct_pred")
    weight, base = visit.get("weight_kg"), visit.get("weight_baseline_kg")
    change = None if weight is None or not base else 100 * (weight - base) / base
    resp = [items.get(q) for q in RESP_ITEMS]
    nut, niv = forecast["nutrition"], forecast["niv"]

    m_swallow = [] if swallow is None else [t["swallow"].format(v=swallow)]
    m_weight = [t["no_weight"] if change is None else t["weight"].format(v=change)]
    m_fvc = [t["no_fvc"] if fvc is None else t["fvc"].format(v=fvc)]
    m_resp = [t["resp"].format(v="/".join("?" if r is None else str(r) for r in resp))]
    niv_soon = _met(niv) or niv["median_days"] <= 365

    lines = [
        _line("discuss_gastrostomy", not _met(nut), m_swallow + m_weight, "ean_discuss", _estimate(nut, "nutrition", t), t),
        _line("fvc_window", (fvc is not None and fvc <= 60) or niv_soon, m_fvc, "aan_fvc", _estimate(niv, "niv", t), t),
        _line("weight_loss", change is not None and change <= -5, m_weight, "lizio_weight",
              _estimate(nut, "nutrition", t), t),
        _line("niv_first", _met(niv) or any(r is not None and r < 4 for r in resp[1:]), m_resp + m_fvc, "ean_niv",
              _estimate(niv, "niv", t), t),
    ]
    return sorted(lines, key=lambda line: not line["fired"])
