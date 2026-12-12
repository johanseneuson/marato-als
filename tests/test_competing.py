import numpy as np
import pandas as pd

from core.competing import (CENSORED, DEATH, NIV, NUTRITION, SAME, aalen_johansen, evaluate, first_events, incidence)
from core.forecast import GRID, split_patients
from core.landmark import build_landmarks
from core.synth import generate, to_frame


def test_first_event_cause_and_death_gap():
    row = {"visit_day": 0, "nutrition_at_risk": True, "niv_at_risk": True, "nutrition_time": 200.0,
           "niv_time": 200.0, "nutrition_event": False, "niv_event": False}
    lm = pd.DataFrame([
        row | {"patient_id": "nut", "nutrition_time": 100.0, "nutrition_event": True},
        row | {"patient_id": "niv", "niv_time": 100.0, "niv_event": True},
        row | {"patient_id": "same", "nutrition_event": True, "niv_event": True},
        row | {"patient_id": "died_soon"},
        row | {"patient_id": "died_late"},
        row | {"patient_id": "alive"},
    ])
    out = first_events(lm, pd.Series({"died_soon": 250.0, "died_late": 900.0}))
    assert out.cause.tolist() == [NUTRITION, NIV, SAME, DEATH, CENSORED, CENSORED]
    assert out.time.tolist() == [100, 100, 200, 250, 200, 200]


def test_aalen_johansen_by_hand():
    # 4 patients: cause 1 at t=1 (1/4), cause 2 at t=2 (3/4 still in, 1 of 3), censored at 3, cause 1 at 4 (1 of 1).
    f = aalen_johansen(np.array([1.0, 2.0, 3.0, 4.0]), np.array([1, 2, 0, 1]), 10)
    assert np.isclose(f[1], 0.25 + 0.75 * (2 / 3)) and np.isclose(f[2], 0.75 / 3)
    assert np.isclose(f[1] + f[2], 1)


def test_incidences_and_survival_add_to_one():
    t = GRID
    s = {"a": np.exp(-t / 500)[None, :], "b": np.exp(-t / 900)[None, :]}
    f = incidence(s)
    assert np.allclose(f["a"] + f["b"] + s["a"] * s["b"], 1, atol=1e-3)


def test_evaluate_runs_on_synthetic_patients():
    train, test = split_patients(build_landmarks(to_frame(generate(500))))
    out = evaluate(train, test, "synth", pd.Series(dtype=float), boot=3)
    assert "death" not in out["causes_modelled"]
    assert 0.5 < out["all_visits"]["competing"]["auc"] <= 1
    assert 0 <= out["all_visits"]["current"]["niv_365"]["decile_error"] < 0.3
