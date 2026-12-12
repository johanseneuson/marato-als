"""Our forecast against the event labels the IDIBELL organisers suggested.

Organiser labels record a decision or treatment: NIV = ALSFRS-R respiratory insufficiency <= 3 (BiPAP use), tube =
swallowing <= 1 (needs tube feeding). Our proxies record the need (FVC < 50% or the breathing items; weight loss >= 10%
or swallowing <= 2). The model is trained on our proxies, unchanged; here it is only scored against their labels.
Original-ALSFRS visits have no respiratory insufficiency item, so they cannot show the NIV label.

    python -m core.label_check --data proact [--boot 200]
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

import numpy as np
import pandas as pd
from lifelines.utils import concordance_index

from core.forecast import Forecaster, features, split_patients
from core.landmark import build_landmarks
from core.landmark_eval import LANDMARKS, landmark_rows
from core.outcomes import derive_events
from core.q5b_check import tube_days

ROOT = Path(__file__).resolve().parent.parent

# our outcome -> (item of the organiser label, the label fires at or below this value)
LABELS = {"niv": ("q12_resp_insufficiency", 3), "nutrition": ("q3_swallowing", 1)}


def label_events(visits: pd.DataFrame, item: str, limit: int) -> pd.DataFrame:
    """Per patient who ever answered the item: first day at or below the limit, else the last day it was answered."""
    seen = visits[visits[item].notna()]
    out = seen.groupby("patient_id").visit_day.agg(first_day="min", last_day="max")
    hit = seen[seen[item].astype(float) <= limit].groupby("patient_id").visit_day.min()
    out["observed"] = out.index.isin(hit.index)
    out["day"] = hit.reindex(out.index).fillna(out.last_day)
    return out


def timing(label: pd.DataFrame, events: pd.DataFrame, outcome: str) -> dict:
    """When our proxy fires relative to the organiser label, in patients whose label appears after their first visit.

    The label item is also part of the proxy (a looser cut-off), so "at or before" holds by construction; what is
    informative is how often and how long before.
    """
    proxy = events[f"{outcome}_day"].where(events[f"{outcome}_observed"].astype(bool)).reindex(label.index)
    later = label.observed & (label.day > label.first_day)
    lead = (label.day - proxy)[later].dropna()
    fired = proxy.notna()
    return {
        "patients_assessed": int(len(label)), "with_label": int(label.observed.sum()),
        "label_at_first_visit": int((label.observed & (label.day <= label.first_day)).sum()),
        "label_after_first_visit": int(later.sum()),
        "proxy_before_pct": 100 * float((proxy[later] < label.day[later]).mean()),
        "same_visit_pct": 100 * float((proxy[later] == label.day[later]).mean()),
        "days_proxy_before_median": float(lead.median()),
        "days_proxy_before_iqr": [float(lead.quantile(.25)), float(lead.quantile(.75))],
        "proxy_reached": int(fired.sum()),
        "proxy_reached_then_label_pct": 100 * float(label.observed[fired].mean()),
        "proxy_not_reached_label_pct": 100 * float(label.observed[~fired].mean()),
    }


def score(model: Forecaster, rows: pd.DataFrame, outcome: str, label: pd.DataFrame, boot: int, seed: int) -> dict:
    """C-index of our 365-day risk for the time to the organiser label; CI resamples patients."""
    item = LABELS[outcome][0]
    time = rows.patient_id.map(label.day).astype(float) - rows.visit_day
    keep = (rows[item].notna() & (time > 0)).to_numpy()  # item answered and label not reached yet
    rows, t = rows[keep], time[keep].to_numpy(float)
    d = rows.patient_id.map(label.observed).to_numpy(bool)
    risk = 1 - model.survival(features(rows), outcome, np.array([365.0]))[:, 0]
    members = list(rows.reset_index(drop=True).groupby("patient_id").indices.values())
    out = {"rows": int(len(rows)), "patients": len(members),
           "with_label": int(rows.patient_id[d].nunique()), "c_index": float(concordance_index(t, -risk, d))}
    if boot:
        rng, draws = np.random.default_rng(seed), []
        for _ in range(boot):
            k = np.concatenate([members[i] for i in rng.integers(0, len(members), len(members))])
            draws.append(concordance_index(t[k], -risk[k], d[k]))
        out["ci95"] = [float(q) for q in np.percentile(draws, [2.5, 97.5])]
    return out


def original_alsfrs(visits: pd.DataFrame) -> dict:
    old = visits.alsfrs_version == "ALSFRS"
    answered = visits.q12_resp_insufficiency.notna().groupby(visits.patient_id).any()
    return {"visits": int(len(visits)), "visits_original_alsfrs": int(old.sum()),
            "patients": int(len(answered)), "patients_without_q12": int((~answered).sum()),
            "patients_with_any_original_visit": int(visits.patient_id[old].nunique())}


def evaluate(visits: pd.DataFrame, data: str, boot: int = 200, seed: int = 2026) -> dict:
    events = derive_events(visits)
    lm = build_landmarks(visits)
    train, test = split_patients(lm)
    model = Forecaster().fit(train, data)
    out: dict = {"data": data, "original_alsfrs": original_alsfrs(visits)}
    for outcome, (item, limit) in LABELS.items():
        label = label_events(visits, item, limit)
        scores = {}
        for day in LANDMARKS:
            scores[f"month_{round(day / 30.4)}"] = score(model, landmark_rows(test, outcome, day), outcome, label, boot, seed)
        pooled = test[test[f"{outcome}_at_risk"] & (test[f"{outcome}_time"] > 0)]
        scores["all_visits"] = score(model, pooled, outcome, label, boot, seed)
        out[outcome] = {"item": item, "limit": limit, "timing": timing(label, events, outcome), "scores": scores}
    return out


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--data", choices=["synth", "proact"], default="proact")
    ap.add_argument("--boot", type=int, default=200)
    args = ap.parse_args()
    visits = pd.read_parquet(ROOT / "data" / "processed" / f"{args.data}_visits.parquet")
    if "alsfrs_version" not in visits:
        visits["alsfrs_version"] = "ALSFRS-R"  # the synthetic cohort only has the revised scale
    res = evaluate(visits, args.data, args.boot)
    if args.data == "proact":  # the one real tube marker, to cross-check the swallowing label
        raw = next((ROOT / "data" / "raw" / "proact").glob("*ALSFRS*.csv"))
        tubes = tube_days(pd.read_csv(raw, encoding="utf-8-sig", low_memory=False))
        label = label_events(visits, *LABELS["nutrition"])
        marked = label.index.astype(str).isin(tubes.index)
        res["q5b_cross_check"] = {
            "with_label": int(label.observed.sum()), "with_q5b": int(marked.sum()),
            "label_patients_with_q5b_pct": 100 * float(marked[label.observed.to_numpy()].mean()),
            "q5b_patients_with_label_pct": 100 * float(label.observed[marked].mean())}
    print(json.dumps(res, indent=2))


if __name__ == "__main__":
    main()
