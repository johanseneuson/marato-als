import numpy as np
import pandas as pd

from core.forecast import split_patients
from core.landmark import MONTH, build_landmarks
from core.lizio import auc, evaluate, fit_logistic, predict_logistic, task_rows
from core.synth import generate, to_frame


def test_logistic_recovers_known_coefficients():
    rng = np.random.default_rng(0)
    x = rng.normal(size=(20_000, 2))
    y = rng.random(20_000) < predict_logistic(np.array([-0.5, 1.0, -2.0]), x)
    assert np.allclose(fit_logistic(x, y.astype(float)), [-0.5, 1.0, -2.0], atol=0.1)


def test_auc_counts_ties_as_half():
    assert auc(np.array([1.0, 2.0, 2.0, 3.0]), np.array([False, False, True, True])) == 0.875


def test_task_rows_labels_and_exclusions():
    row = {"visit_day": 0.0, "nutrition_at_risk": True, "age": 60.0, "bulbar": 10.0, "fvc_pct_pred": 80.0}
    lm = pd.DataFrame([
        row | {"patient_id": "soon", "nutrition_time": 100.0, "nutrition_event": True},
        row | {"patient_id": "late", "nutrition_time": 400.0, "nutrition_event": True},
        row | {"patient_id": "lost", "nutrition_time": 90.0, "nutrition_event": False},
        row | {"patient_id": "nofvc", "nutrition_time": 400.0, "nutrition_event": False, "fvc_pct_pred": np.nan},
    ])
    rows, counts = task_rows(lm, 0)
    assert dict(zip(rows.patient_id, rows.y)) == {"soon": True, "late": False}
    assert counts == {"event_free_at_landmark": 4, "censored_before_horizon": 1, "missing_a_predictor": 1}
    assert task_rows(lm.assign(visit_day=0.0), 6)[0].empty  # the only visit is 6 months old: too stale
    assert MONTH * 6 > 90


def test_evaluate_runs_on_synthetic_patients():
    train, test = split_patients(build_landmarks(to_frame(generate(400))))
    res = evaluate(train, test, "synth", boot=5)
    assert 0.5 < res["month_0"]["ours"]["auc"] <= 1
    assert len(res["month_0"]["auc_gain_ci95"]) == 2
