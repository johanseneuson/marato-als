import pytest

from core.forecast import Forecaster, features, split_patients
from core.landmark import build_landmarks
from core.leakage import DEFINING, TOTAL, VARIANTS, evaluate, table
from core.outcomes import EVENTS
from core.synth import generate, to_frame


@pytest.fixture(scope="module")
def split():
    return split_patients(build_landmarks(to_frame(generate(300, seed=5))))


def test_dropped_names_are_real_features(split):
    columns = set(features(split[0]).columns)
    for e in EVENTS:
        assert set(DEFINING[e]) <= columns and set(TOTAL) <= columns


def test_all_predictors_matches_production_model(split):
    train, test = split
    res = evaluate(train, test, "synth", boot=0)
    model = Forecaster().fit(train, "synth")
    for e in EVENTS:
        rows = test[test[f"{e}_at_risk"] & (test[f"{e}_time"] > 0)]
        assert res[e]["all_visits"]["rows"] == len(rows)
        assert set(model.models[e].params_.loc["lambda_"].index) >= set(DEFINING[e])
        for v in VARIANTS:
            assert 0.4 < res[e]["all_visits"][v]["c_index"]["value"] <= 1
        # Removing what defines the event cannot help much.
        r = res[e]["all_visits"]
        assert r["no_defining"]["c_index"]["value"] < r["all"]["c_index"]["value"] + 0.01


def test_bootstrap_and_table(split):
    res = evaluate(*split, "synth", boot=20)
    m = res["niv"]["first_visit"]["no_defining"]["c_index"]
    assert m["ci95"][0] <= m["value"] <= m["ci95"][1] and len(m["gap_ci95"]) == 2
    assert table(res).count("\n") == 1 + len(EVENTS) * 2 * len(VARIANTS)
