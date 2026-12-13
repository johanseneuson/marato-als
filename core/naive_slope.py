"""Comparator: what a clinician can do by eye, a straight line from each value to its threshold.

For every input of an outcome, extend the patient's own rate of decline until it crosses the event threshold and take
the earliest crossing. No training. Two rates:
  since_onset   from a normal value at symptom onset (ALSFRS-R item 4, FVC 100%) to today
  since_first   from the first recorded value to today, falling back to since_onset at the first visit
Weight has no value at onset, so it only uses the recorded history. A patient whose line never crosses gets the cap,
ordered among themselves by overall ALSFRS-R points lost per month (a tie-break that favours the rule).

    python -m core.naive_slope --data synth|proact     # same held-out patients as core.forecast
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

import numpy as np
import pandas as pd
from lifelines.utils import concordance_index

from core.forecast import HORIZONS, Forecaster, _censoring_survival, auc, features, split_patients
from core.landmark import MONTH, build_landmarks
from core.outcomes import EVENTS, FVC_LIMIT, WEIGHT_LOSS_PCT

ROOT = Path(__file__).resolve().parent.parent
RULES = ("since_onset", "since_first")
CAP = 3650.0
# column, value at which the event is met, value assumed at symptom onset (None: unknown)
LIMITS = {
    "nutrition": (("q3_swallowing", 2, 4), ("weight_kg", None, None)),
    "niv": (("fvc_pct_pred", FVC_LIMIT, 100), ("q11_orthopnea", 3, 4), ("q12_resp_insufficiency", 3, 4)),
}


def days_to_threshold(lm: pd.DataFrame, event: str, rule: str) -> np.ndarray:
    """Predicted days from each row's visit to the event. Uses only that row and earlier visits."""
    months_ill = (lm.days_since_onset.astype(float) / MONTH).clip(lower=3)
    best = pd.Series(np.inf, index=lm.index)
    for col, limit, normal in LIMITS[event]:
        value = lm[col].astype(float)
        if col == "weight_kg":
            limit = lm.weight_baseline_kg.astype(float) * (1 - WEIGHT_LOSS_PCT / 100)
        rate = pd.Series(np.nan, index=lm.index)  # units lost per month
        if normal is not None:
            rate = (normal - value) / months_ill
        if rule == "since_first" or normal is None:
            seen = value.notna()
            day = lm.visit_day.where(seen).groupby(lm.patient_id).ffill()
            start = value.groupby(lm.patient_id).transform("first")
            months = (day - lm.visit_day.where(seen).groupby(lm.patient_id).transform("min")) / MONTH
            history = (start - value) / months.where(months > 0)
            rate = history.where(history.notna(), rate)
        days = (value - limit).clip(lower=0) / rate.where(rate > 0) * MONTH
        best = np.minimum(best, days.fillna(np.inf))
    overall = ((48 - lm.alsfrs_total.astype(float)) / months_ill).clip(0, 5).fillna(0)
    return np.where(best < CAP, best, CAP - overall)


def _scores(t, d, predicted_days, risks, g) -> dict:
    out = {"c_index": float(concordance_index(t, predicted_days, d))}
    for tau, risk in zip(HORIZONS, risks):
        out[f"auc_{tau}"] = auc(t, d, risk, tau, g)
    return out


def compare(model: Forecaster, test: pd.DataFrame, boot: int = 200, seed: int = 2026) -> dict:
    x, out = features(test), {}
    days = {(e, r): days_to_threshold(test, e, r) for e in EVENTS for r in RULES}
    for e in EVENTS:
        s = model.survival(x, e, np.array(HORIZONS, float))
        out[e] = {}
        base = test[f"{e}_at_risk"] & (test[f"{e}_time"] > 0)
        for group, mask in (("all_visits", base), ("first_visit", base & (test.visit_number == 1)),
                            ("follow_up", base & (test.visit_number > 1))):
            rows = np.flatnonzero(mask)
            t, d = test[f"{e}_time"].to_numpy(float)[rows], test[f"{e}_event"].to_numpy(bool)[rows]
            g = _censoring_survival(t, d)
            res = {"rows": len(rows),
                   "model": _scores(t, d, s[rows, -1], [1 - s[rows, i] for i in range(len(HORIZONS))], g)}
            for r in RULES:
                p = days[e, r][rows]
                res[r] = _scores(t, d, p, [-p] * len(HORIZONS), g)
            # Patient bootstrap of the C-index gap between the model and the better rule.
            best = max(RULES, key=lambda r: res[r]["c_index"])
            ids = test.patient_id.to_numpy()[rows]
            members = [np.flatnonzero(ids == i) for i in pd.unique(ids)]
            rng, gaps = np.random.default_rng(seed), []
            p = days[e, best][rows]
            for _ in range(boot):
                k = np.concatenate([members[i] for i in rng.integers(0, len(members), len(members))])
                gaps.append(concordance_index(t[k], s[rows, -1][k], d[k]) - concordance_index(t[k], p[k], d[k]))
            res["best_rule"] = best
            res["c_index_gain"] = res["model"]["c_index"] - res[best]["c_index"]
            if boot:
                res["c_index_gain_ci95"] = [float(q) for q in np.percentile(gaps, [2.5, 97.5])]
            out[e][group] = res
    return out


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--data", choices=["synth", "proact"], default="synth")
    ap.add_argument("--boot", type=int, default=200)
    args = ap.parse_args()
    lm = build_landmarks(pd.read_parquet(ROOT / "data" / "processed" / f"{args.data}_visits.parquet"))
    train, test = split_patients(lm)
    print(json.dumps(compare(Forecaster().fit(train, args.data), test, args.boot), indent=2))


if __name__ == "__main__":
    main()
