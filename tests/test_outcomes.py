import math

import numpy as np
import pandas as pd

from core.landmark import build_landmarks
from core.outcomes import derive_events, km_median, summarize
from core.synth import generate, to_frame


def patient(pid, **series):
    """Healthy visits every 90 days, overridden per column."""
    n = max(len(v) for v in series.values()) if series else 3
    base = {
        "patient_id": pid, "synthetic": True, "visit_day": [90 * i for i in range(n)],
        "weight_kg": 70.0, "weight_baseline_kg": 70.0, "fvc_pct_pred": 90.0,
        "onset": "spinal", "age": 60, "sex": "F", "days_since_onset": [300 + 90 * i for i in range(n)],
        "alsfrs_total": 48,
    }
    items = ("q1_speech", "q2_salivation", "q3_swallowing", "q4_handwriting", "q5_cutting", "q6_dressing",
             "q7_turning", "q8_walking", "q9_stairs", "q10_dyspnea", "q11_orthopnea", "q12_resp_insufficiency")
    return pd.DataFrame(base | {q: 4 for q in items} | series)


def test_event_at_visit_k_and_censored():
    e = derive_events(patient("A", q3_swallowing=[4, 3, 2, 1])).loc["A"]
    assert (e.nutrition_day, e.nutrition_observed, e.nutrition_at_first) == (180, True, False)
    assert (e.niv_day, e.niv_observed) == (270, False)
    assert e.order == "nutrition_first"


def test_thresholds():
    weight = derive_events(patient("A", weight_kg=[70, 63.1, 63.0])).loc["A"]
    assert weight.nutrition_day == 180  # exactly 10% loss counts
    assert derive_events(patient("B", fvc_pct_pred=[90, 50, 49])).loc["B"].niv_day == 180
    assert derive_events(patient("C", q11_orthopnea=[4, 3, 3])).loc["C"].niv_day == 90
    assert derive_events(patient("D", q12_resp_insufficiency=[4, 4, 3])).loc["D"].niv_day == 180


def test_both_same_visit_and_never():
    both = derive_events(patient("A", q3_swallowing=[4, 2], fvc_pct_pred=[90, 40])).loc["A"]
    assert both.order == "same_visit"
    assert derive_events(patient("B")).loc["B"].order == "neither"


def test_missing_values_never_trigger_and_end_follow_up():
    e = derive_events(patient("A", fvc_pct_pred=[90, np.nan], q11_orthopnea=[4, np.nan],
                              q12_resp_insufficiency=[4, np.nan])).loc["A"]
    assert (e.niv_day, e.niv_observed) == (0, False)


def test_km_median_uses_censored_patients():
    assert km_median(pd.Series([1, 2, 3, 4]), pd.Series([True, False, True, True])) == 3
    assert math.isnan(km_median(pd.Series([1, 2]), pd.Series([False, False])))


def test_times_count_from_first_visit():
    df = patient("A", q3_swallowing=[4, 3, 2])
    df["visit_day"] += 50
    assert summarize(derive_events(df))["nutrition_km_median_days"] == 180


def test_landmarks():
    lm = build_landmarks(patient("A", q3_swallowing=[4, 3, 2], fvc_pct_pred=[90, np.nan, 80]))
    assert lm.nutrition_at_risk.tolist() == [True, True, False]
    assert lm.nutrition_time.tolist()[:2] == [180, 90] and math.isnan(lm.nutrition_time[2])
    assert lm.nutrition_event.tolist() == [True, True, False]
    assert lm.niv_time.tolist() == [180, 90, 0] and not lm.niv_event.any()
    assert lm.fvc_pct_pred.tolist() == [90, 90, 80]
    assert math.isnan(lm.q3_swallowing_slope[0]) and lm.q3_swallowing_change[1] == -1


def test_features_ignore_the_future():
    df = to_frame(generate(40, seed=5))
    full = build_landmarks(df)
    cut = build_landmarks(df[df.visit_day <= 200])
    features = [c for c in cut.columns if not c.startswith(("nutrition_", "niv_"))]
    pd.testing.assert_frame_equal(cut[features], full[full.visit_day <= 200][features].reset_index(drop=True))
    assert summarize(derive_events(df))["patients"] == 40
