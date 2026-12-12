"""Landmark dataset: one row per patient per visit, features known at that visit and time to each event after it.

To fit a model for event e, use rows with `<e>_at_risk` and `<e>_time > 0`. Features never use later visits.
"""
from __future__ import annotations

import numpy as np
import pandas as pd

from core.outcomes import EVENTS, derive_events, weight_loss_pct
from core.schema import ALSFRS_ITEMS

MONTH = 30.44
SUBSCORES = {
    "bulbar": ALSFRS_ITEMS[:3],
    "fine_motor": ALSFRS_ITEMS[3:6],
    "gross_motor": ALSFRS_ITEMS[6:9],
    "respiratory": ALSFRS_ITEMS[9:],
}
TRACKED = ("alsfrs_total", "bulbar", "respiratory", "q3_swallowing", "weight_kg", "fvc_pct_pred")
STATIC = ("onset", "age", "sex")


def build_landmarks(visits: pd.DataFrame) -> pd.DataFrame:
    df = visits.sort_values(["patient_id", "visit_day"]).reset_index(drop=True)
    numeric = [*ALSFRS_ITEMS, "alsfrs_total", "weight_kg", "weight_baseline_kg", "fvc_pct_pred"]
    df[numeric] = df[numeric].astype("float64")

    out = df[["patient_id", "synthetic", "visit_day", "days_since_onset", *STATIC]].copy()
    out["visit_number"] = df.groupby("patient_id").cumcount() + 1
    for name, items in SUBSCORES.items():
        df[name] = df[list(items)].sum(axis=1, min_count=len(items))

    pid = df.patient_id
    values = [*ALSFRS_ITEMS, "alsfrs_total", *SUBSCORES, "weight_kg", "weight_baseline_kg", "fvc_pct_pred"]
    # Last observation carried forward: only past visits fill a gap.
    now = df.groupby("patient_id")[values].ffill()
    out[values] = now
    out["weight_loss_pct"] = weight_loss_pct(now)

    for col in TRACKED:
        seen = df[col].notna()
        day = df.visit_day.where(seen).groupby(pid).ffill()
        first_value = df.groupby("patient_id")[col].transform("first")
        first_day = df.visit_day.where(seen).groupby(pid).transform("min")
        months = (day - first_day) / MONTH
        out[f"{col}_slope"] = (now[col] - first_value) / months.where(months > 0)
        out[f"{col}_change"] = now[col] - now[col].groupby(pid).shift()

    events = derive_events(df)
    for e in EVENTS:
        day = out.patient_id.map(events[f"{e}_day"])
        observed = out.patient_id.map(events[f"{e}_observed"]).astype(bool)
        at_risk = day.notna() & ~(observed & (day <= out.visit_day))
        out[f"{e}_at_risk"] = at_risk
        out[f"{e}_time"] = np.where(at_risk, np.maximum(day - out.visit_day, 0), np.nan)
        out[f"{e}_event"] = at_risk & observed
    return out
