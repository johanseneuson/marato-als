import copy
import json
import pickle

import numpy as np
import pytest

from core.forecast import ROOT, Forecaster, auc, split_patients
from core.landmark import build_landmarks
from core.synth import generate, to_frame


@pytest.fixture(scope="module")
def model():
    return Forecaster().fit(build_landmarks(to_frame(generate(500, seed=11))), "synth")


@pytest.fixture(scope="module")
def visits():
    return json.loads((ROOT / "fixtures" / "patient_example.json").read_text())["visits"]


def test_contract_shape(model, visits):
    example = json.loads((ROOT / "fixtures" / "forecast_example.json").read_text())
    out = model.predict(visits[:2])
    assert set(out) == set(example)
    for e in ("nutrition", "niv"):
        f = out[e]
        assert set(f) == set(example[e])
        assert f["p10_days"] <= f["median_days"] <= f["p90_days"]
        values = [s for _, s in f["curve"]]
        assert values[0] == 1 and values == sorted(values, reverse=True)
    assert 0 <= out["p_resp_first"] <= 1 and out["synthetic_data"] is True
    json.dumps(out)


def test_worse_visit_brings_events_closer(model, visits):
    stable = dict(visits[0], visit_day=90, days_since_onset=390)
    worse = dict(visits[1], fvc_pct_pred=60.0, weight_kg=68.0)
    a, b = model.predict([visits[0], stable]), model.predict([visits[0], worse])
    assert b["nutrition"]["median_days"] < a["nutrition"]["median_days"]
    assert b["niv"]["median_days"] < a["niv"]["median_days"]
    assert b["drivers"] and all(d["text"] for d in b["drivers"])


def test_event_already_met(model, visits):
    met = copy.deepcopy(visits)
    met[-1]["alsfrs"]["q3_swallowing"] = 2  # swallowing 2 = nutrition proxy met
    out = model.predict(met)
    assert out["nutrition"] == {"median_days": 0, "p10_days": 0, "p90_days": 0, "curve": [[0, 0.0]]}
    assert out["p_resp_first"] == 0 and out["act_before_day"] == 0


def test_split_is_by_patient_and_pickles(model):
    train, test = split_patients(build_landmarks(to_frame(generate(50, seed=2))))
    assert not set(train.patient_id) & set(test.patient_id)
    assert pickle.loads(pickle.dumps(model)).data == "synth"


def test_auc():
    time, event = np.array([1.0, 2, 10, 11]), np.array([True, True, False, False])
    assert auc(time, event, np.array([0.9, 0.8, 0.2, 0.1]), 5, lambda t: np.ones(len(t))) == 1
