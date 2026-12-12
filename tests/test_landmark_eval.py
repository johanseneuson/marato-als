import numpy as np
import pandas as pd
import pytest

from core.forecast import split_patients
from core.landmark import build_landmarks
from core.landmark_eval import LANDMARKS, evaluate, landmark_rows, table, threshold_risk
from core.synth import generate, to_frame


@pytest.fixture(scope="module")
def lm():
    return build_landmarks(to_frame(generate(300, seed=5)))


def test_threshold_rule_by_hand():
    rows = pd.DataFrame({"q3_swallowing": [4, 3, 4], "weight_loss_pct": [2.0, 0.0, 8.0],
                         "fvc_pct_pred": [90.0, np.nan, 60.0], "q10_dyspnea": [4, 2, 4]})
    assert threshold_risk(rows, "nutrition").tolist() == pytest.approx([0.2, 0.5, 0.8])
    assert threshold_risk(rows, "niv").tolist() == pytest.approx([0.2, 0.25, 0.8])


def test_one_row_per_patient_at_risk(lm):
    for day in LANDMARKS:
        rows = landmark_rows(lm, "nutrition", day)
        assert rows.patient_id.is_unique
        assert (rows.visit_day <= day).all() and rows.nutrition_at_risk.all() and (rows.nutrition_time > 0).all()
    assert (landmark_rows(lm, "niv", 0).visit_number == 1).all()


def test_evaluate_structure(lm):
    train, test = split_patients(lm)
    res = evaluate(train, test, "synth", boot=20)
    r = res["nutrition"]["month_0"]
    assert r["patients"] == test[test.visit_number == 1].pipe(
        lambda x: x[x.nutrition_at_risk & (x.nutrition_time > 0)]).patient_id.nunique()
    for m in ("model", "latest_cox", "threshold"):
        assert 0.5 < r[m]["c_index"] <= 1 and len(r[m]["c_index_ci95"]) == 2
    assert r["gap_vs_latest_cox"]["ci95"][0] <= r["gap_vs_latest_cox"]["ci95"][1]
    assert res["niv"]["pooled_rows_model"]["rows"] >= res["niv"]["pooled_rows_model"]["patients"]
    assert "| nutrition | 0 mo |" in table(res)
