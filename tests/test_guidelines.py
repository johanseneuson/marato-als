import json
from pathlib import Path

import pytest

from core.guidelines import QUOTES, T, checklist

ROOT = Path(__file__).resolve().parent.parent
FORECAST = json.loads((ROOT / "fixtures" / "forecast_example.json").read_text(encoding="utf-8"))
VISITS = json.loads((ROOT / "fixtures" / "patient_example.json").read_text(encoding="utf-8"))["visits"]
MET = {"median_days": 0, "p10_days": 0, "p90_days": 0, "curve": [[0, 0.0]]}


def test_quotes_are_verbatim_from_literature():
    lit = (ROOT / "memory" / "LITERATURE.md").read_text(encoding="utf-8")
    for quote, _source in QUOTES.values():
        assert quote in lit


def test_lines_and_languages():
    for lang in T:
        out = checklist(FORECAST, VISITS[-1], lang)
        assert [line["id"] for line in out if line["fired"]] == [line["id"] for line in out][: sum(l["fired"] for l in out)]
        assert {line["id"] for line in out} == {"discuss_gastrostomy", "fvc_window", "weight_loss", "niv_first"}
        assert all(T[lang]["proxy"] in line["estimate"] for line in out)


def test_rules_fire_on_hand_made_visits():
    calm = {"alsfrs": {"q3_swallowing": 4, "q10_dyspnea": 4, "q11_orthopnea": 4, "q12_resp_insufficiency": 4},
            "weight_kg": 70.0, "weight_baseline_kg": 70.0, "fvc_pct_pred": 95.0}
    far = {"median_days": 900, "p10_days": 500, "p90_days": 1500}
    fired = {l["id"] for l in checklist({"nutrition": far, "niv": far}, calm) if l["fired"]}
    assert fired == {"discuss_gastrostomy"}
    worse = calm | {"alsfrs": calm["alsfrs"] | {"q11_orthopnea": 3}, "weight_kg": 66.0, "fvc_pct_pred": 58.0}
    out = {l["id"]: l for l in checklist({"nutrition": MET, "niv": far}, worse)}
    assert not out["discuss_gastrostomy"]["fired"] and out["fvc_window"]["fired"] and out["weight_loss"]["fired"]
    assert out["niv_first"]["fired"] and "FVC 58%" in out["fvc_window"]["measured"]
    assert "-5.7%" in out["weight_loss"]["measured"] and "already met" in out["weight_loss"]["estimate"]


def test_missing_values_do_not_crash():
    v = {"alsfrs": {}, "weight_kg": None, "weight_baseline_kg": None, "fvc_pct_pred": None}
    out = checklist(FORECAST, v)
    assert any("no FVC" in l["measured"] for l in out)


def test_api_returns_guidelines():
    from fastapi.testclient import TestClient
    from api.main import create_app
    c = TestClient(create_app(None, {"S0001": json.loads(json.dumps(VISITS))}))
    out = c.post("/api/forecast?lang=ca", json={"visits": VISITS[:2]}).json()
    assert out["guidelines"] and out["guidelines"][0]["title"] in T["ca"].values()
