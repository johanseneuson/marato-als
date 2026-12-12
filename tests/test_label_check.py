import pandas as pd

from core.label_check import evaluate, label_events, original_alsfrs, timing
from core.outcomes import derive_events
from core.synth import generate, to_frame


def visits_by_hand():
    rows = [("a", 0, 4), ("a", 100, 3), ("a", 200, 3),   # label at day 100
            ("b", 0, 4), ("b", 90, 4),                   # censored at day 90
            ("c", 0, None)]                              # original ALSFRS: never answered
    return pd.DataFrame(rows, columns=["patient_id", "visit_day", "q12_resp_insufficiency"])


def test_label_events_by_hand():
    out = label_events(visits_by_hand(), "q12_resp_insufficiency", 3)
    assert list(out.index) == ["a", "b"]
    assert out.day.tolist() == [100, 90] and out.observed.tolist() == [True, False]


def test_timing_by_hand():
    label = label_events(visits_by_hand(), "q12_resp_insufficiency", 3)
    events = pd.DataFrame({"niv_day": [40.0, 90.0], "niv_observed": [True, False]}, index=["a", "b"])
    out = timing(label, events, "niv")
    assert out["proxy_before_pct"] == 100 and out["days_proxy_before_median"] == 60
    assert out["proxy_reached"] == 1 and out["proxy_reached_then_label_pct"] == 100


def test_original_alsfrs_counted():
    v = visits_by_hand().assign(alsfrs_version=["ALSFRS-R"] * 5 + ["ALSFRS"])
    assert original_alsfrs(v)["patients_without_q12"] == 1


def test_runs_on_synthetic_cohort():
    v = to_frame(generate(400, seed=5)).assign(alsfrs_version="ALSFRS-R")
    res = evaluate(v, "synth", boot=5)
    events = derive_events(v)
    for outcome in ("niv", "nutrition"):
        t = res[outcome]["timing"]
        assert t["proxy_before_pct"] + t["same_visit_pct"] > 99.9  # the proxy contains the label item
        assert t["proxy_reached"] <= events[f"{outcome}_observed"].sum()
        assert 0.4 < res[outcome]["scores"]["all_visits"]["c_index"] <= 1
