import json

import pytest

from core.schema import ALSFRS_ITEMS, Visit
from core.synth import ROOT, generate, load_visits, to_frame


@pytest.fixture(scope="module")
def df():
    return to_frame(generate(600, seed=1))


def test_schema_matches_contract_example():
    example = json.loads((ROOT / "fixtures" / "patient_example.json").read_text())
    for d in example["visits"]:
        assert Visit.from_dict(d).to_dict() == d


def test_ranges(df):
    assert df.synthetic.all()
    assert df[list(ALSFRS_ITEMS)].isin(range(5)).all().all()
    assert (df[list(ALSFRS_ITEMS)].sum(axis=1) == df.alsfrs_total).all()
    assert df.weight_kg.dropna().between(30, 180).all()
    assert df.fvc_pct_pred.dropna().between(0, 140).all()
    assert df.age.between(25, 85).all()
    assert df.groupby("patient_id").visit_day.apply(lambda s: s.iloc[0] == 0 and s.is_monotonic_increasing).all()


def test_cohort_shape(df):
    first = df.groupby("patient_id").first()
    assert 0.18 < (first.onset == "bulbar").mean() < 0.33
    g = df.groupby("patient_id")
    months = g.visit_day.max() / 30.44
    slope = (g.alsfrs_total.first() - g.alsfrs_total.last())[months > 5] / months[months > 5]
    assert 0.5 < slope.mean() < 1.5
    fvc = df.dropna(subset=["fvc_pct_pred"]).groupby("patient_id")
    span = (fvc.visit_day.last() - fvc.visit_day.first()) / 30.44
    drop = ((fvc.fvc_pct_pred.first() - fvc.fvc_pct_pred.last()) / span)[span > 5]
    assert 1.0 < drop.mean() < 3.5
    bulbar = df.groupby("onset").q3_swallowing.mean()
    assert bulbar["bulbar"] < bulbar["spinal"]


def test_both_outcomes_occur_and_either_can_come_first(df):
    nutrition = (df.weight_kg <= 0.9 * df.weight_baseline_kg) | (df.q3_swallowing <= 2)
    niv = (df.fvc_pct_pred < 50) | (df.q11_orthopnea <= 3) | (df.q12_resp_insufficiency <= 3)
    day = lambda mask: df[mask].groupby("patient_id").visit_day.min().reindex(df.patient_id.unique()).fillna(1e9)
    a, b = day(nutrition), day(niv)
    assert 0.2 < (a < 1e9).mean() < 0.9
    assert 0.2 < (b < 1e9).mean() < 0.9
    assert (a < b).mean() > 0.1 and (b < a).mean() > 0.1


def test_parquet_roundtrip_and_determinism(tmp_path):
    visits = generate(20, seed=3)
    assert visits == generate(20, seed=3)
    path = tmp_path / "v.parquet"
    to_frame(visits).to_parquet(path, index=False)
    assert load_visits(path) == visits
