"""Export deterministic typical bulbar vs spinal decline trajectories from core/synth.py
for the /how Fig. 1 operable anatomy figure.

All trajectories are SYNTHETIC (calibrated to core/synth.py rates; clinical threshold
cut-offs cited in memory/LITERATURE.md and paper/results/T6.md).

Run: python -m core.export_anatomy
"""
from __future__ import annotations

import json
from pathlib import Path

from core.synth import DOMAIN_RATE, FVC_RATE, ONSET_MULT, ROOT

OUT = ROOT / "app" / "src" / "explainer" / "figures" / "anatomy_model.json"


def _clip(v: float, lo: float, hi: float) -> float:
    return max(lo, min(hi, v))


def _trajectory(onset: str, months: int = 24) -> dict:
    """Typical-patient (speed=1.0, median onset delay) deterministic trajectory from clinic visit 0."""
    bulbar_rate = DOMAIN_RATE["bulbar"] * ONSET_MULT[onset]["bulbar"]
    # Typical patient arrives ~12 months after symptom onset (core/synth.py line 43).
    # Bulbar onset starts bulbar decline immediately; spinal onset has a ~7-month bulbar delay.
    bulbar_delay = 1.0 if onset == "bulbar" else 7.0
    fvc_delay = 5.0 if onset == "bulbar" else 3.5
    fvc_rate = FVC_RATE * 0.8  # typical patient factor in core/synth.py line 53

    # Start of follow-up (month 0 = first clinic visit, 12 months post-onset)
    t0 = 12.0
    fvc0 = 101.0  # core/synth.py line 52
    metabolic_loss = 0.25  # % weight/mo, core/synth.py line 59
    dysphagia_loss = 1.0   # % weight/mo per unit dysphagia, core/synth.py line 60

    weight_rel = 100.0
    points = []
    nutrition_month: int | None = None
    niv_month: int | None = None

    for m in range(months + 1):
        t = t0 + m
        bulbar_lost = bulbar_rate * max(0.0, t - bulbar_delay)
        q3 = round(_clip(4.0 - bulbar_lost, 0.0, 4.0), 2)
        q1 = round(_clip(4.0 - bulbar_lost * 0.95, 0.0, 4.0), 2)

        fvc = round(_clip(fvc0 - fvc_rate * max(0.0, t - fvc_delay), 15.0, 105.0), 1)
        q10 = round(_clip(4.0 - max(0.0, (85.0 - fvc) / 15.0), 0.0, 4.0), 2)
        q11 = round(_clip(4.0 - max(0.0, (65.0 - fvc) / 12.0), 0.0, 4.0), 2)
        q12 = round(_clip(4.0 - max(0.0, (48.0 - fvc) / 10.0), 0.0, 4.0), 2)

        if m > 0:
            dysphagia = max(0.0, bulbar_lost - 0.8)
            monthly_pct = metabolic_loss * min(1.0, t / 12.0) + dysphagia_loss * min(dysphagia, 2.0)
            weight_rel = max(60.0, weight_rel * (1.0 - monthly_pct / 100.0))

        wt_loss_pct = round(100.0 - weight_rel, 1)
        nutrition_met = wt_loss_pct >= 10.0 or q3 <= 2.0
        niv_met = fvc < 50.0 or q11 <= 3.0 or q12 <= 3.0

        if nutrition_met and nutrition_month is None:
            nutrition_month = m
        if niv_met and niv_month is None:
            niv_month = m

        points.append({
            "month": m,
            "q1_speech": q1,
            "q3_swallowing": q3,
            "bulbar_strength": round(_clip(q3 / 4.0, 0.12, 1.0), 3),
            "weight_loss_pct": wt_loss_pct,
            "fvc_pct_pred": fvc,
            "q10_dyspnea": q10,
            "q11_orthopnea": q11,
            "q12_resp_insufficiency": q12,
            "resp_strength": round(_clip((fvc - 15.0) / 85.0, 0.12, 1.0), 3),
            "nutrition_met": nutrition_met,
            "niv_met": niv_met,
        })

    first_event = "none"
    if nutrition_month is not None and niv_month is not None:
        first_event = "nutrition" if nutrition_month <= niv_month else "niv"
    elif nutrition_month is not None:
        first_event = "nutrition"
    elif niv_month is not None:
        first_event = "niv"

    return {
        "onset": onset,
        "nutrition_month": nutrition_month,
        "niv_month": niv_month,
        "first_event": first_event,
        "points": points,
    }


def build_payload() -> dict:
    return {
        "synthetic": True,
        "source": "core/synth.py (deterministic typical-patient rates; exported by core/export_anatomy.py)",
        "thresholds": {
            "nutrition": "weight loss >= 10% (EAN 2024 / AAN 2009) or q3_swallowing <= 2 (assumed, T6)",
            "niv": "FVC < 50% pred (AAN 2009 / EAN 2024) or q11_orthopnea <= 3 or q12_resp_insufficiency <= 3 (assumed, T6)",
        },
        "real_proact_context": {
            "nutrition_median_days_bulbar": 210,
            "nutrition_median_days_spinal": 552,
            "source": "paper/results/T78.md",
        },
        "trajectories": {
            "bulbar": _trajectory("bulbar"),
            "spinal": _trajectory("spinal"),
        },
    }


def main() -> None:
    payload = build_payload()
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")
    b = payload["trajectories"]["bulbar"]
    s = payload["trajectories"]["spinal"]
    print(
        f"Exported {OUT.relative_to(ROOT)} | "
        f"bulbar: nut mo {b['nutrition_month']}, niv mo {b['niv_month']} ({b['first_event']}) | "
        f"spinal: nut mo {s['nutrition_month']}, niv mo {s['niv_month']} ({s['first_event']})"
    )


if __name__ == "__main__":
    main()
