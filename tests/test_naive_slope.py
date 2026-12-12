import numpy as np
import pandas as pd

from core.forecast import Forecaster, split_patients
from core.landmark import MONTH, build_landmarks
from core.naive_slope import CAP, compare, days_to_threshold
from core.synth import generate, to_frame


def rows(fvc):
    n = len(fvc)
    return pd.DataFrame({
        "patient_id": ["P1"] * n, "visit_day": [i * MONTH for i in range(n)],
        "days_since_onset": [10 * MONTH + i * MONTH for i in range(n)], "alsfrs_total": [48] * n,
        "fvc_pct_pred": fvc, "q11_orthopnea": [4] * n, "q12_resp_insufficiency": [4] * n,
    })


def test_straight_line_to_the_threshold():
    lm = rows([90, 80])
    # 10 points a month since the first visit: 30 points above the limit of 50 take 3 months.
    assert np.isclose(days_to_threshold(lm, "niv", "since_first")[1], 3 * MONTH)
    # From 100 at onset, 20 points in 11 months: 30 more take 16.5 months.
    assert np.isclose(days_to_threshold(lm, "niv", "since_onset")[1], 16.5 * MONTH)


def test_no_decline_gets_the_cap():
    assert days_to_threshold(rows([100, 100]), "niv", "since_first").tolist() == [CAP, CAP]


def test_later_visits_do_not_change_earlier_predictions():
    a = days_to_threshold(rows([90, 80, 79]), "niv", "since_first")
    b = days_to_threshold(rows([90, 80, 20]), "niv", "since_first")
    assert a[:2].tolist() == b[:2].tolist()


def test_compare_runs_on_synthetic_patients():
    lm = build_landmarks(to_frame(generate(300)))
    train, test = split_patients(lm)
    out = compare(Forecaster().fit(train, "synth"), test, boot=5)
    for e in ("nutrition", "niv"):
        res = out[e]["all_visits"]
        assert 0.5 < res["model"]["c_index"] <= 1
        assert len(res["c_index_gain_ci95"]) == 2
