import pandas as pd

import core.outcomes as outcomes
from core.sensitivity import definition


def visits():
    base = dict(weight_baseline_kg=70.0, weight_kg=70.0, fvc_pct_pred=80.0, q3_swallowing=4, q11_orthopnea=4,
                q12_resp_insufficiency=4)
    rows = [dict(base, patient_id="A", visit_day=0), dict(base, patient_id="A", visit_day=90, q3_swallowing=3),
            dict(base, patient_id="A", visit_day=180, q3_swallowing=2, q11_orthopnea=2)]
    return pd.DataFrame(rows)


def test_reference_matches_core_outcomes():
    df = visits()
    expected = outcomes.derive_events(df)
    with definition():
        got = outcomes.derive_events(df)
    pd.testing.assert_frame_equal(got, expected)


def test_variants_move_events():
    df = visits()
    with definition(q3=3):
        assert outcomes.derive_events(df).loc["A", "nutrition_day"] == 90
    with definition(nutrition_items=False):
        ev = outcomes.derive_events(df).loc["A"]
        assert not ev.nutrition_observed and ev.nutrition_day == 180
    with definition(resp=1):
        assert not outcomes.derive_events(df).loc["A", "niv_observed"]
    # patch is undone afterwards
    assert outcomes.derive_events(df).loc["A", "nutrition_day"] == 180
