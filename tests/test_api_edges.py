"""Bad input must get a 4xx with a message, never a 500: the live demo is driven by phones and hand-typed visits."""
import copy
import json

import pytest
from fastapi.testclient import TestClient

from api.main import FIXTURES, MAX_VISITS, create_app

from core.forecast import Forecaster
from core.landmark import build_landmarks
from core.synth import generate, to_frame

VISITS = json.loads((FIXTURES / "patient_example.json").read_text(encoding="utf-8"))["visits"]
READING = {"neck_peak_vel_dps": 120.0, "neck_smoothness": -6.0, "neck_offplane_ratio": 0.2, "hold_s": 25.0}


@pytest.fixture(scope="module")
def model():
    return Forecaster().fit(build_landmarks(to_frame(generate(300, seed=4))), "synth")


@pytest.fixture(params=["mock", "model"])
def c(request, model):
    m = model if request.param == "model" else None
    return TestClient(create_app(m, {"S0001": copy.deepcopy(VISITS)}), raise_server_exceptions=False)


def visits(**change):
    vs = copy.deepcopy(VISITS)
    vs[-1].update(change)
    return {"visits": vs}


def is_client_error(r):
    assert 400 <= r.status_code < 500, (r.status_code, r.text[:200])
    assert r.json().get("detail"), r.text[:200]


def test_unknown_patient(c):
    is_client_error(c.get("/api/patients/NOPE"))
    is_client_error(c.get("/api/patients/" + "x" * 5000))


@pytest.mark.parametrize("change", [
    {"visit_day": -30},
    {"visit_day": 10**12},
    {"days_since_onset": -5},
    {"days_since_onset": 10**9},
    {"age": 300},
    {"age": -1},
    {"alsfrs_total": 99},
    {"weight_kg": -70.0},
    {"weight_kg": 1e308},
    {"fvc_pct_pred": 5000.0},
])
def test_visit_out_of_range(c, change):
    is_client_error(c.post("/api/forecast", json=visits(**change)))


def test_alsfrs_item_out_of_range(c):
    body = visits()
    body["visits"][-1]["alsfrs"]["q3_swallowing"] = 7
    is_client_error(c.post("/api/forecast", json=body))


def test_missing_fvc_and_weight_still_forecasts(c):
    body = copy.deepcopy({"visits": VISITS})
    for v in body["visits"]:
        v["fvc_pct_pred"] = v["weight_kg"] = v["weight_baseline_kg"] = None
    r = c.post("/api/forecast", json=body)
    assert r.status_code == 200, r.text[:200]
    assert 0 <= r.json()["p_resp_first"] <= 1


def test_all_items_missing(c):
    body = copy.deepcopy({"visits": VISITS})
    for v in body["visits"]:
        v["alsfrs"] = {}
        v["alsfrs_total"] = None
    r = c.post("/api/forecast", json=body)
    assert r.status_code == 200 or 400 <= r.status_code < 500, r.text[:200]


def test_malformed_forecast_bodies(c):
    for bad in ({}, {"visits": []}, {"visits": "x"}, {"visits": [{"patient_id": "S0001"}]}, [1, 2]):
        is_client_error(c.post("/api/forecast", json=bad))
    is_client_error(c.post("/api/forecast", content=b"{not json", headers={"content-type": "application/json"}))
    is_client_error(c.post("/api/forecast?lang=xx", json=visits()))
    raw = json.dumps(visits()).replace('"fvc_pct_pred": 71.0', '"fvc_pct_pred": NaN')
    assert "NaN" in raw
    is_client_error(c.post("/api/forecast", content=raw.encode(), headers={"content-type": "application/json"}))


def test_too_many_visits(c):
    many = [dict(VISITS[-1], visit_day=i) for i in range(MAX_VISITS + 1)]
    is_client_error(c.post("/api/forecast", json={"visits": many}))


def test_sensor_bad_posts(c):
    for bad in ({"neck_peak_vel_dps": "fast"}, {"extra": 1}, [1, 2], {"hold_s": -3.0}, {"neck_peak_vel_dps": 1e9},
                {"neck_offplane_ratio": 50.0}):
        is_client_error(c.post("/api/sensor", json=bad))
    for raw in (b'{"neck_peak_vel_dps": NaN}', b'{"hold_s": Infinity}', b'{"hold_s": 1e999}', b"x" * 200_000):
        is_client_error(c.post("/api/sensor", content=raw, headers={"content-type": "application/json"}))
    # nothing bad was stored: the poll still serialises
    assert c.get("/api/sensor").status_code == 200
    assert c.post("/api/sensor", json=READING).json() == {"ok": True}
    assert {k: v for k, v in c.get("/api/sensor").json()["sensor"].items() if v is not None} == READING


def test_summary_bad_forecasts(c):
    for bad in ({"forecast": {}}, {"forecast": {"nutrition": "x"}}, {"forecast": {"nutrition": {}, "niv": None}},
                {"forecast": [], "lang": "en"}, {"forecast": {}, "lang": "xx"}):
        is_client_error(c.post("/api/summary", json=bad))


def test_figure_names(c):
    for name in ("../main.tex", "..%2F..%2FAGENTS.md", "nope.png", "A.PNG"):
        assert c.get(f"/api/model/figure/{name}").status_code in (404, 422)
