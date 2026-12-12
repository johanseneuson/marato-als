import numpy as np
import pandas as pd

from core.forecast import Forecaster, split_patients
from core.landmark import build_landmarks
from core.q5b_check import A, B, c_index, timing, tube_days
from core.synth import generate, to_frame


def test_tube_day_ignores_rows_that_answer_both_versions():
    raw = pd.DataFrame({"subject_id": [1, 1, 1, 2], "ALSFRS_Delta": [0, 30, 60, 0],
                        A: [4.0, 2.0, np.nan, 4.0], B: [np.nan, 0.0, 1.0, np.nan]})
    assert tube_days(raw).to_dict() == {"1": 60}
    assert tube_days(raw, strict=False).to_dict() == {"1": 30}


def test_timing_counts_who_came_first():
    events = pd.DataFrame({"first_day": [0, 0, 0], "nutrition_day": [30.0, 200.0, 300.0],
                           "nutrition_observed": [True, True, False]}, index=["a", "b", "c"])
    out = timing(events, pd.Series({"a": 90, "b": 100, "c": 100}))
    assert out["tube_after_first_visit"] == 3
    assert np.isclose(out["proxy_before_tube_pct"], 100 / 3) and np.isclose(out["proxy_never_pct"], 100 / 3)
    assert out["days_proxy_before_tube_median"] == -20  # 60 days before for a, 100 days after for b


def test_c_index_on_synthetic_patients():
    lm = build_landmarks(to_frame(generate(400)))
    train, test = split_patients(lm)
    tubes = test[test.nutrition_event.astype(bool)].groupby("patient_id").apply(
        lambda g: float((g.visit_day + g.nutrition_time).iloc[0]) + 60, include_groups=False)
    out = c_index(Forecaster().fit(train, "synth"), test, tubes, boot=5)
    assert 0.5 < out["first_visit"]["c_index"] <= 1 and len(out["all_visits"]["ci95"]) == 2
