"""Why the forecast moved since the last visit, and plain-language summaries.

Drivers are model associations, not causal effects: each group of features is set back to its previous-visit value
and we report how much the median time to the first of the two events changes.
"""
from __future__ import annotations

from collections.abc import Callable

import pandas as pd

MONTH = 30.44
# group -> (raw value shown to the clinician, model features reverted together)
GROUPS = {
    "q3_swallowing": ("q3_swallowing", ["q3_swallowing", "q3_swallowing_slope", "q1_speech", "bulbar_score"]),
    "weight_kg": ("weight_kg", ["weight_kg", "weight_loss_pct", "weight_kg_slope"]),
    "fvc_pct_pred": ("fvc_pct_pred", ["fvc_pct_pred", "fvc_missing", "fvc_pct_pred_slope"]),
    "respiratory": ("respiratory", ["respiratory_score"]),
    "alsfrs_total": ("alsfrs_total", ["fine_motor_score", "gross_motor_score", "alsfrs_total_slope",
                                      "points_lost_per_month"]),
}
MIN_EFFECT_DAYS = 3


NAMES = {
    "en": {"q3_swallowing": "Swallowing score", "fvc_pct_pred": "FVC (% predicted)",
           "respiratory": "Respiratory subscore", "alsfrs_total": "ALSFRS-R total"},
    "es": {"q3_swallowing": "Puntuación de deglución", "fvc_pct_pred": "CVF (% del teórico)",
           "respiratory": "Subescala respiratoria", "alsfrs_total": "ALSFRS-R total"},
    "ca": {"q3_swallowing": "Puntuació de deglució", "fvc_pct_pred": "CVF (% del teòric)",
           "respiratory": "Subescala respiratòria", "alsfrs_total": "ALSFRS-R total"},
}
WORDS = {  # dropped, rose, lost, gained, "kg since last visit", "below baseline"
    "en": ("dropped", "rose", "Lost", "Gained", "kg since last visit", "below baseline"),
    "es": ("bajó", "subió", "Ha perdido", "Ha ganado", "kg desde la última visita", "por debajo del inicio"),
    "ca": ("ha baixat", "ha pujat", "Ha perdut", "Ha guanyat", "kg des de l'última visita", "per sota de l'inici"),
}


def _text(group: str, before: float, after: float, loss_pct: float | None, lang: str = "en") -> str:
    lang = lang if lang in WORDS else "en"
    dropped, rose, lost, gained, kg_since, below = WORDS[lang]
    down = after < before
    if group == "weight_kg":
        since = f" ({loss_pct:.0f}% {below})" if loss_pct is not None and loss_pct >= 0.5 else ""
        return f"{lost if down else gained} {abs(after - before):.1f} {kg_since}{since}"
    return f"{NAMES[lang][group]} {dropped if down else rose} {before:.0f}→{after:.0f}"


def localize(drivers: list[dict], lang: str) -> list[dict]:
    """The same drivers with their text in `lang` (en, es, ca). Returns new dicts: the API caches forecasts."""
    return [d | {"text": _text(d["feature"], d["before"], d["after"], d.get("loss_pct"), lang)}
            if "before" in d else dict(d) for d in drivers]


def drivers(now: pd.Series, before: pd.Series | None, raw_now: pd.Series, raw_before: pd.Series | None,
            median_first: Callable[[pd.Series], float], top: int = 4) -> list[dict]:
    """now/before: model feature rows; raw_*: landmark rows with the clinical values."""
    if before is None:
        return []
    current = median_first(now)
    out = []
    for group, (raw, features) in GROUPS.items():
        a, b = raw_before.get(raw), raw_now.get(raw)
        if pd.isna(a) or pd.isna(b) or a == b:
            continue
        reverted = now.copy()
        reverted[features] = before[features]
        effect = current - median_first(reverted)
        if abs(effect) >= MIN_EFFECT_DAYS:
            loss = raw_now.get("weight_loss_pct")
            loss = None if loss is None or pd.isna(loss) else float(loss)
            out.append({"feature": group, "change": round(float(b - a), 1), "effect_days": int(round(effect)),
                        "before": float(a), "after": float(b), "loss_pct": loss,
                        "text": _text(group, float(a), float(b), loss)})
    return sorted(out, key=lambda d: -abs(d["effect_days"]))[:top]


def _months(days: float) -> str:
    n = max(1, round(days / MONTH))
    return f"~{n} month{'s' if n > 1 else ''}"


def summaries(nutrition: dict, niv: dict, p_resp_first: float, met: dict[str, bool], fvc: float | None) -> dict:
    parts, fvc_text = [], "" if fvc is None else f" FVC now {fvc:.0f}%."
    for key, label, f in (("nutrition", "Nutritional threshold", nutrition), ("niv", "NIV criteria", niv)):
        if met[key]:
            parts.append(f"{label} already met.")
        else:
            parts.append(f"{label}: median {_months(f['median_days'])} "
                         f"(80% range {_months(f['p10_days'])} to {_months(f['p90_days'])}).")
    if not any(met.values()):
        parts.append(f"Probability that breathing criteria come first: {p_resp_first:.0%}.")
    clinician = " ".join(parts) + fvc_text + " Research prototype: proxy outcomes, not a clinical recommendation."

    if met["nutrition"] or met["niv"]:
        family = ("Some of the signs the care team watches for are already present. "
                  "This is a good moment to talk with them about support for eating and breathing.")
    else:
        soonest = min(nutrition["median_days"], niv["median_days"])
        change = ("Changes in eating or breathing are possible in the coming months." if soonest <= 270
                  else "Changes in eating or breathing are possible within about a year or two." if soonest <= 730
                  else "We will look at this again at the next visit.")
        family = (f"{change} Every person is different and this estimate is updated at each visit. "
                  "Talking about options early, such as a feeding tube or a breathing mask, keeps choices open.")
    return {"summary_clinician": clinician, "summary_family": family}
