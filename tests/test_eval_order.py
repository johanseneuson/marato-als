import numpy as np
import pandas as pd

from core.eval_order import auc, calibration, known_order


def lm(rows):
    cols = ["nutrition_time", "nutrition_event", "niv_time", "niv_event", "nutrition_at_risk", "niv_at_risk"]
    return pd.DataFrame(rows, columns=cols)


def test_known_order_respects_censoring():
    o = known_order(lm([
        (100, 1, 300, 1, True, True),   # nutrition observed first
        (300, 1, 100, 1, True, True),   # NIV first
        (100, 1, 300, 0, True, True),   # nutrition first, NIV censored later: known
        (300, 1, 100, 0, True, True),   # nutrition at 300 but NIV censored at 100: unknown
        (200, 1, 200, 1, True, True),   # same visit
        (500, 0, 400, 0, True, True),   # no events
        (100, 1, 300, 1, False, True),  # already past nutrition threshold: not evaluated
    ]))
    assert o.tolist()[:6] == ["nutrition", "niv", "nutrition", "unknown", "same", "unknown"]
    assert pd.isna(o.iloc[6])


def test_auc_and_calibration():
    y = np.array([True, True, False, False])
    assert auc(np.array([0.9, 0.8, 0.2, 0.1]), y) == 1.0
    assert auc(np.array([0.1, 0.2, 0.8, 0.9]), y) == 0.0
    assert auc(np.array([0.5, 0.5, 0.5, 0.5]), y) == 0.5
    rng = np.random.default_rng(0)
    p = rng.random(2000)
    cal = calibration(p, rng.random(2000) < p)
    assert len(cal) == 10 and all(abs(pred - obs) < 0.1 for pred, obs, _ in cal)
