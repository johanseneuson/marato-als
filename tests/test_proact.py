from pathlib import Path

import pytest

pytest.importorskip("pandas")
pytest.importorskip("pyarrow")

from core.proact import ITEMS, build_visits, cohort_summary, to_records  # noqa: E402

FIX = Path(__file__).parent / "fixtures" / "proact_mini"


@pytest.fixture(scope="module")
def df():
    return build_visits(FIX)


def row(df, pid, day):
    r = df[(df.patient_id == pid) & (df.visit_day == day)]
    assert len(r) == 1
    return r.iloc[0]


def test_one_row_per_visit(df):
    assert len(df) == 7
    assert df.groupby("patient_id").size().to_dict() == {"1001": 3, "1002": 2, "1003": 2}


def test_alsfrs_r_items_and_total(df):
    r = row(df, "1001", 0)
    assert [r[i] for i in ITEMS] == [4, 4, 4, 3, 3, 3, 4, 3, 2, 4, 4, 4]
    assert r.alsfrs_total == 42 and r.alsfrs_version == "ALSFRS-R"


def test_q5b_used_when_q5a_missing(df):
    assert row(df, "1001", 182).q5_cutting == 2


def test_old_alsfrs_q10_maps_to_dyspnea_only(df):
    r = row(df, "1002", 0)
    assert r.q10_dyspnea == 4 and r.alsfrs_version == "ALSFRS"
    assert r.isna()[["q11_orthopnea", "q12_resp_insufficiency", "alsfrs_total"]].all()


def test_fvc_best_trial_within_window(df):
    assert row(df, "1001", 0).fvc_pct_pred == 82  # max of trials, measured day 2
    assert row(df, "1003", 85).fvc_pct_pred == 66
    assert row(df, "1001", 182).isna()["fvc_pct_pred"]  # nearest FVC is 18 days away -> null
    assert row(df, "1001", 0).fvc_source == "recorded"


def test_fvc_from_litres_and_subject_normal(df):
    r = row(df, "1002", 120)  # no pct recorded: best litres 3.0 / predicted normal 4.0
    assert r.fvc_pct_pred == pytest.approx(75.0) and r.fvc_source == "subject_normal"


def test_weight_units_window_and_baseline(df):
    r = row(df, "1002", 120)
    assert r.weight_kg == pytest.approx(170 * 0.45359237)
    assert r.weight_baseline_kg == pytest.approx(180 * 0.45359237)
    assert row(df, "1003", 85).isna()["weight_kg"]
    assert row(df, "1001", 182).weight_kg == 65.0


def test_static_fields(df):
    r = row(df, "1001", 91)
    assert (r.age, r.sex, r.onset, r.days_since_onset) == (61, "F", "spinal", 501)
    assert row(df, "1002", 0).onset == "bulbar"  # mixed onset -> bulbar
    assert not df.synthetic.any()


def test_records_follow_contract(df):
    rec = to_records(df)[0]
    assert set(rec) == {"patient_id", "synthetic", "visit_day", "alsfrs", "alsfrs_total", "weight_kg",
                        "weight_baseline_kg", "fvc_pct_pred", "onset", "age", "sex", "days_since_onset", "sensor"}
    assert list(rec["alsfrs"]) == ITEMS and rec["sensor"] is None
    old = [r for r in to_records(df) if r["patient_id"] == "1002"][0]
    assert old["alsfrs"]["q11_orthopnea"] is None and old["alsfrs_total"] is None


def test_summary_and_parquet(df, tmp_path):
    s = cohort_summary(df)
    assert s["n_patients"] == 3 and s["n_visits"] == 7
    p = tmp_path / "v.parquet"
    df.to_parquet(p, index=False)
    import pandas as pd
    assert len(pd.read_parquet(p)) == 7
