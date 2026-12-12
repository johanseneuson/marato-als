"""ML benchmark (#247): runs end to end on a small synthetic cohort and scores every method on the same rows."""
import importlib.util

import numpy as np
import pandas as pd
import pytest

from core.landmark import build_landmarks
from core.synth import generate, to_frame

pytestmark = pytest.mark.skipif(
    importlib.util.find_spec("sksurv") is None or importlib.util.find_spec("torch") is None,
    reason="optional ML dependencies (requirements-ml.txt) not installed")


@pytest.fixture(scope="module")
def result():
    from core.forecast import split_patients
    from core.ml_benchmark import evaluate
    lm = build_landmarks(to_frame(generate(300, 7)))
    train, test = split_patients(lm)
    return evaluate(train, test, "synth", boot=10, max_train=3000, epochs=3)


def test_every_method_scored_on_same_rows(result):
    for e in ("nutrition", "niv"):
        r = result[e]["month_0"]
        assert r["patients"] > 5
        for m in result["methods"]:
            assert 0.0 <= r[m]["c_index"] <= 1.0, m
            assert r[m]["auc_365"] != r[m]["auc_365"] or 0.0 <= r[m]["auc_365"] <= 1.0
        assert "gap_vs_rsf" in r and "gap_vs_first_visit_cox" in r


def test_neural_risk_is_a_cumulative_probability():
    from core.ml_benchmark import NeuralSurv
    from core.forecast import split_patients
    lm = build_landmarks(to_frame(generate(120, 3)))
    train, test = split_patients(lm)
    net = NeuralSurv(recurrent=True, epochs=2).fit(train, "nutrition")
    rows = test[test.nutrition_at_risk & (test.nutrition_time > 0)].head(20)
    r = net.risk(rows, [180, 365], test)
    assert r.shape == (len(rows), 2)
    assert np.all((r >= 0) & (r <= 1 + 1e-6)) and np.all(r[:, 1] >= r[:, 0] - 1e-6)
