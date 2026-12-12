"""Lizio et al. 2026 style model on PRO-ACT, and ours on the same task.

Their task: from one visit, will gastrostomy happen within 6 months? Predictors of their anamnestic and functional
model: age, ALSFRS-R bulbar subscore, FVC % predicted (logistic regression). PRO-ACT has no gastrostomy dates, so the
outcome is our nutrition proxy within 180 days. Their coefficients are not used: the model is refitted on our training
patients, so this is a re-implementation of the specification, not an external validation of their model.

    python -m core.lizio --data synth|proact
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

import numpy as np
import pandas as pd

from core.forecast import Forecaster, features, split_patients
from core.landmark import MONTH, build_landmarks

ROOT = Path(__file__).resolve().parent.parent
HORIZON = 180
LANDMARKS = (0, 6, 12)  # months after the first visit
MAX_AGE_OF_VISIT = 90  # days: an older visit does not describe the patient at the landmark
PREDICTORS = ["age", "bulbar", "fvc_pct_pred"]


def fit_logistic(x: np.ndarray, y: np.ndarray, iters: int = 50) -> np.ndarray:
    """Maximum likelihood (Newton); returns intercept then coefficients."""
    a = np.column_stack([np.ones(len(x)), x])
    w = np.zeros(a.shape[1])
    for _ in range(iters):
        p = 1 / (1 + np.exp(-a @ w))
        step = np.linalg.solve((a * (p * (1 - p))[:, None]).T @ a + 1e-8 * np.eye(len(w)), a.T @ (y - p))
        w += step
        if np.abs(step).max() < 1e-9:
            break
    return w


def predict_logistic(w: np.ndarray, x: np.ndarray) -> np.ndarray:
    return 1 / (1 + np.exp(-(w[0] + x @ w[1:])))


def auc(score: np.ndarray, label: np.ndarray) -> float:
    others = np.sort(score[~label])
    below = (np.searchsorted(others, score[label], "left") + np.searchsorted(others, score[label], "right")) / 2
    return float(below.mean() / len(others))


def task_rows(lm: pd.DataFrame, month: int) -> tuple[pd.DataFrame, dict]:
    """One row per patient at the landmark, with `y` = proxy within HORIZON days of that visit."""
    t = month * MONTH
    since = lm.visit_day - lm.groupby("patient_id").visit_day.transform("first")
    rows = lm[since <= t].groupby("patient_id").tail(1)
    fresh = t - since[rows.index] <= MAX_AGE_OF_VISIT
    rows = rows[fresh & rows.nutrition_at_risk & (rows.nutrition_time > 0)]
    y = rows.nutrition_event.astype(bool) & (rows.nutrition_time <= HORIZON)
    known = y | (rows.nutrition_time >= HORIZON)
    complete = rows[PREDICTORS].notna().all(axis=1)
    counts = {"event_free_at_landmark": int(len(rows)), "censored_before_horizon": int((~known).sum()),
              "missing_a_predictor": int((known & ~complete).sum())}
    keep = known & complete
    return rows[keep].assign(y=y[keep]), counts


def evaluate(train: pd.DataFrame, test: pd.DataFrame, data: str, boot: int = 200, seed: int = 2026) -> dict:
    model = Forecaster().fit(train, data)
    out = {}
    for month in LANDMARKS:
        fit_rows, _ = task_rows(train, month)
        rows, counts = task_rows(test, month)
        x_train = fit_rows[PREDICTORS].to_numpy(float)
        w = fit_logistic(x_train, fit_rows.y.to_numpy(float))
        p = {"lizio_refit": predict_logistic(w, rows[PREDICTORS].to_numpy(float)),
             # features() is built on all test rows, then picked, so slopes keep each patient's history
             "ours": 1 - model.survival(features(test).loc[rows.index], "nutrition", np.array([HORIZON], float))[:, 0]}
        y = rows.y.to_numpy(bool)
        scores = lambda k: {n: (auc(v[k], y[k]), float(((v[k] - y[k]) ** 2).mean())) for n, v in p.items()}  # noqa: E731
        point = scores(np.arange(len(y)))
        rng = np.random.default_rng(seed)
        draws = [scores(rng.integers(0, len(y), len(y))) for _ in range(boot)]

        def ci(fn):
            return [float(q) for q in np.percentile([fn(d) for d in draws], [2.5, 97.5])] if draws else []

        res = {**counts, "patients": int(len(y)), "events": int(y.sum()), "train_patients": int(len(fit_rows))}
        for n in p:
            res[n] = {"auc": point[n][0], "auc_ci95": ci(lambda d, n=n: d[n][0]),
                      "brier": point[n][1], "brier_ci95": ci(lambda d, n=n: d[n][1])}
        res["auc_gain"] = point["ours"][0] - point["lizio_refit"][0]
        res["auc_gain_ci95"] = ci(lambda d: d["ours"][0] - d["lizio_refit"][0])
        out[f"month_{month}"] = res
    return out


def main(argv=None) -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--data", choices=["synth", "proact"], default="synth")
    ap.add_argument("--boot", type=int, default=200)
    args = ap.parse_args(argv)
    lm = build_landmarks(pd.read_parquet(ROOT / "data" / "processed" / f"{args.data}_visits.parquet"))
    train, test = split_patients(lm)
    print(json.dumps(evaluate(train, test, args.data, args.boot), indent=2))


if __name__ == "__main__":
    main()
