"""Nutrition and NIV events per patient (proxies defined in memory/CONTRACT.md), with right censoring.

Input: a visit table with one row per visit and contract field names as flat columns (see core.synth.to_frame).
Run: python -m core.outcomes [visits.parquet]
"""
from __future__ import annotations

import sys

import numpy as np
import pandas as pd

EVENTS = ("nutrition", "niv")
INPUTS = {
    "nutrition": ("weight_kg", "q3_swallowing"),
    "niv": ("fvc_pct_pred", "q11_orthopnea", "q12_resp_insufficiency"),
}
WEIGHT_LOSS_PCT = 10.0
FVC_LIMIT = 50.0


def weight_loss_pct(df: pd.DataFrame) -> pd.Series:
    return 100 * (df.weight_baseline_kg - df.weight_kg) / df.weight_baseline_kg


def event_flags(df: pd.DataFrame) -> pd.DataFrame:
    """Per visit: is each criterion met? A missing value never triggers an event."""
    num = df.astype({c: "float64" for e in EVENTS for c in INPUTS[e]} | {"weight_baseline_kg": "float64"})
    return pd.DataFrame({
        "nutrition": (weight_loss_pct(num) >= WEIGHT_LOSS_PCT - 1e-9) | (num.q3_swallowing <= 2),
        "niv": (num.fvc_pct_pred < FVC_LIMIT) | (num.q11_orthopnea <= 3) | (num.q12_resp_insufficiency <= 3),
    }, index=df.index)


def derive_events(df: pd.DataFrame) -> pd.DataFrame:
    """One row per patient, indexed by patient_id.

    <event>_day: visit_day of the first visit meeting the criterion, else of the last visit where it could be
    assessed (censored), else NaN. <event>_observed: True if the event happened. <event>_at_first: already met
    at the first visit (prevalent, so not predictable). first_day: first visit_day (real data may not start at 0).
    order: which event was seen first.
    """
    flags = event_flags(df)
    pid = df.patient_id
    out = pd.DataFrame(index=pd.Index(pid.unique(), name="patient_id"))
    first_day = df.groupby("patient_id").visit_day.min()
    out["first_day"] = first_day.reindex(out.index)
    for e in EVENTS:
        hit = df.visit_day[flags[e]].groupby(pid[flags[e]]).min().reindex(out.index)
        assessed = df[list(INPUTS[e])].notna().any(axis=1)
        last = df.visit_day[assessed].groupby(pid[assessed]).max().reindex(out.index)
        out[f"{e}_day"] = hit.fillna(last).astype("float64")
        out[f"{e}_observed"] = hit.notna()
        out[f"{e}_at_first"] = hit.notna() & (hit == out.first_day)

    a, b = out.nutrition_day, out.niv_day
    ao, bo = out.nutrition_observed, out.niv_observed
    out["order"] = np.select(
        [ao & bo & (a == b), ao & (~bo | (a < b)), bo & (~ao | (b < a))],
        ["same_visit", "nutrition_first", "niv_first"],
        default="neither",
    )
    return out


def km_median(time: pd.Series, observed: pd.Series) -> float:
    """Kaplan-Meier median time to event; NaN if the curve never reaches 0.5."""
    t, d = time.to_numpy(dtype=float), observed.to_numpy(dtype=bool)
    survival = 1.0
    for u in np.unique(t[d]):
        survival *= 1 - ((t == u) & d).sum() / (t >= u).sum()
        if survival <= 0.5 + 1e-12:
            return float(u)
    return float("nan")


def summarize(events: pd.DataFrame) -> dict:
    """Cohort figures. Times and order use only patients event-free for both outcomes at their first visit."""
    free = events[~events.nutrition_at_first & ~events.niv_at_first]
    either = free[free.order != "neither"]
    out = {"patients": len(events), "event_free_at_first_visit": len(free)}
    for e in EVENTS:
        out[f"{e}_rate_pct"] = 100 * events[f"{e}_observed"].mean()
        out[f"{e}_at_first_pct"] = 100 * events[f"{e}_at_first"].mean()
        time = (free[f"{e}_day"] - free.first_day).dropna()
        out[f"{e}_km_median_days"] = km_median(time, free[f"{e}_observed"][time.index])
    for order in ("niv_first", "nutrition_first", "same_visit"):
        out[f"{order}_pct_of_either"] = 100 * (either.order == order).mean() if len(either) else float("nan")
    return out


def main() -> None:
    path = sys.argv[1] if len(sys.argv) > 1 else "data/processed/synth_visits.parquet"
    df = pd.read_parquet(path)
    print("SYNTHETIC data" if df.synthetic.all() else "data includes real patients", "-", path)
    for k, v in summarize(derive_events(df)).items():
        print(f"{k}: {v:.1f}" if isinstance(v, float) else f"{k}: {v}")


if __name__ == "__main__":
    main()
