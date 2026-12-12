import numpy as np
import pandas as pd
import pytest

from core import forecast, metrics
from core.baseline import DfsRule, FirstVisitCox, carried_forward, delta_fs, dfs_group, evaluate, fit_cox
from core.landmark import build_landmarks
from core.synth import generate, to_frame


@pytest.fixture(scope="module")
def split():
    return metrics.split_patients(build_landmarks(to_frame(generate(600, seed=8))))


def test_split_matches_dynamic_model(split):
    lm = pd.concat(split)
    a, b = forecast.split_patients(lm)
    assert set(a.patient_id) == set(split[0].patient_id)
    assert not set(split[0].patient_id) & set(split[1].patient_id)


def test_kaplan_meier_by_hand():
    km = metrics.KaplanMeier([1, 2, 2, 3, 4], [1, 1, 0, 1, 0])
    assert km([0, 1, 2, 3.5, 9]) == pytest.approx([1, 0.8, 0.6, 0.3, 0.3])


def test_concordance_matches_lifelines():
    from lifelines.utils import concordance_index

    rng = np.random.default_rng(0)
    t = rng.exponential(100, 400).round()
    d = rng.random(400) < 0.6
    s = np.round(t / 100 + rng.normal(0, 1, 400), 1)  # ties in predictions too
    assert metrics.concordance(t, s, d) == pytest.approx(concordance_index(t, s, d), abs=2e-3)


def test_cox_recovers_effect():
    rng = np.random.default_rng(1)
    x = rng.normal(size=(3000, 2))
    t = rng.exponential(1 / np.exp(0.8 * x[:, 0]))
    beta, times, h0 = fit_cox(x, t, np.ones(3000, bool), penalizer=0)
    assert beta == pytest.approx([0.8, 0.0], abs=0.08)
    assert np.all(np.diff(h0) > 0)


def test_delta_fs_groups():
    lm = pd.DataFrame({"alsfrs_total": [46, 37, 18, None], "days_since_onset": [365, 365, 365, 365]})
    assert delta_fs(lm).round(2).tolist()[:3] == [0.17, 0.92, 2.5]
    assert dfs_group(lm).tolist() == [0, 1, 2, 1]


def test_carried_forward_is_conditional(split):
    train, test = split
    model = FirstVisitCox().fit(train)
    rows = test.nutrition_at_risk & (test.nutrition_time > 0)
    s = carried_forward(model, test, rows, "nutrition")(np.array([0.0, 180, 365]))
    assert s[:, 0] == pytest.approx(1)
    assert np.all(np.diff(s, axis=1) <= 1e-12) and np.all((s >= 0) & (s <= 1))
    first = rows & (test.visit_number == 1)
    direct = model.first_visit_survival(test[first].set_index("patient_id"), "nutrition", np.array([365.0]))
    assert s[first[rows].to_numpy(), 2] == pytest.approx(direct[:, 0])


def test_evaluate_structure(split):
    out = evaluate(*split, "synth")
    for e in ("nutrition", "niv"):
        for subset in ("all_visits", "first_visit", "follow_up_visits"):
            for name in ("dfs_rule", "first_visit_cox", "dynamic"):
                m = out[e][subset][name]
                assert 0.5 < m["c_index"] <= 1 and 0 <= m["brier_365"] < 0.5
    assert DfsRule().fit(split[0]).curves["niv"][2](np.array([0.0]))[0] == 1
