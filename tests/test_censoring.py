import numpy as np
import pandas as pd
import pytest

from core.censoring import (Refit, add_labels, dropout_groups, gaps, last_two_slope, midpoint_events, patient_events,
                            score, sensitivity_events, steep_dropouts)
from core.forecast import split_patients
from core.landmark import build_landmarks
from core.outcomes import EVENTS
from core.synth import generate, to_frame


@pytest.fixture(scope="module")
def data():
    visits = to_frame(generate(250, seed=3))
    ev = patient_events(visits)
    return visits, ev, add_labels(build_landmarks(visits), ev)


def test_midpoint_lies_between_previous_and_event_visit(data):
    _, ev, _ = data
    mid = midpoint_events(ev)
    for e in EVENTS:
        known = ev[f"{e}_prev"].notna()
        assert known.any()
        assert (ev[f"{e}_prev"][known] < ev[f"{e}_day"][known]).all()
        assert (mid[f"{e}_day"][known] < ev[f"{e}_day"][known]).all()
        assert (mid[f"{e}_day"][known] > ev[f"{e}_prev"][known]).all()
        assert mid[f"{e}_day"][~known].equals(ev[f"{e}_day"][~known])  # censored and first-visit events unchanged


def test_midpoint_labels_never_later_than_visit_labels(data):
    _, _, lm = data
    for e in EVENTS:
        rows = lm[f"{e}_time_visit"].notna() & lm[f"{e}_time_midpoint"].notna()
        assert (lm[f"{e}_time_midpoint"][rows] <= lm[f"{e}_time_visit"][rows] + 1e-9).all()
        assert (lm[f"{e}_event_midpoint"] == lm[f"{e}_event_visit"]).all()


def test_gaps_positive(data):
    visits, ev, _ = data
    g = gaps(visits, ev)
    assert g["nutrition"]["median_gap_days"] > 0 and g["all_visits_median_gap_days"] > 0


def test_last_two_slope_on_toy_visits():
    v = pd.DataFrame({"patient_id": ["a"] * 3 + ["b"] * 2, "visit_day": [0, 30.44, 60.88, 0, 5],
                      "alsfrs_total": [40.0, 38.0, 36.0, 40.0, 30.0]})
    s = last_two_slope(v, pd.Series({"a": 60.88, "b": 5}))
    assert s["a"] == pytest.approx(-2.0)
    assert np.isnan(s["b"])  # gap shorter than MIN_GAP
    assert last_two_slope(v, pd.Series({"a": 30.44, "b": 5}))["a"] == pytest.approx(-2.0)  # stops at the stop day


def test_sensitivity_marks_steep_dropouts_as_events(data):
    visits, ev, _ = data
    groups = {e: dropout_groups(visits, ev, e, pd.Series(dtype=float)) for e in EVENTS}
    assert (groups["niv"].group == "dropout").any()
    steep = steep_dropouts(groups)
    alt = sensitivity_events(ev, steep)
    for e, (ids, cut) in steep.items():
        assert (groups[e].slope[ids] <= cut).all() and (groups[e].group[ids] == "dropout").all()
        assert alt.loc[ids, f"{e}_observed"].all()
        assert (alt.loc[ids, f"{e}_day"] == ev.loc[ids, "last_day"] + 90).all()
        rest = ev.index.difference(ids)
        assert alt.loc[rest, f"{e}_day"].equals(ev.loc[rest, f"{e}_day"])


def test_refit_and_score_run_with_interval_model(data):
    _, _, lm = data
    train, test = split_patients(lm)
    models = {"visit": Refit().fit(train, "synth", "_visit"), "interval": Refit().fit(train, "synth", "_visit", interval=True)}
    out = score(test, "niv", {n: (m, "_visit") for n, m in models.items()}, boot=5)
    for n in models:
        assert 0.5 < out[n]["c_index"] <= 1 and 0 <= out[n]["predicted"] <= 1
    assert len(out["interval"]["c_index_change_ci95"]) == 2
