import json

import pytest
from fastapi.testclient import TestClient

from api.main import FIXTURES, create_app
from core.forecast import Forecaster
from core.landmark import build_landmarks
from core.synth import generate, to_frame

VISITS = json.loads((FIXTURES / "patient_example.json").read_text(encoding="utf-8"))["visits"]


# The API returns every sensor field; the five research measures are null when the client did not send them.
NEW_NULLS = {k: None for k in ("turn_peak_vel_dps", "turn_smoothness", "turn_offplane_ratio", "ddk_rate", "ddk_irregularity")}


def client(model=None):
    return TestClient(create_app(model, {"S0001": json.loads(json.dumps(VISITS))}))


@pytest.fixture(scope="module")
def model():
    return Forecaster().fit(build_landmarks(to_frame(generate(300, seed=4))), "synth")


def test_patients_and_sensor():
    c = client()
    assert c.get("/api/patients").json() == [{"patient_id": "S0001", "synthetic": True, "n_visits": 3,
                                             "onset": "bulbar"}]
    assert c.get("/api/patients/S9999").status_code == 404
    reading = {"neck_peak_vel_dps": 99.0, "neck_smoothness": -5.0, "neck_offplane_ratio": 0.1, "hold_s": 30.0}
    assert c.post("/api/sensor", json=reading).json() == {"ok": True}
    assert c.get("/api/patients/S0001").json()["visits"][-1]["sensor"] == {**reading, **NEW_NULLS}
    assert c.post("/api/sensor", json={"name": "x"}).status_code == 422


def test_sensor_poll_sees_new_readings():
    c = client()
    first = c.get("/api/sensor").json()
    assert first["seq"] == 0 and first["patient_id"] == "S0001" and first["received_at"] is None
    reading = {"neck_peak_vel_dps": 120.0, "neck_smoothness": -6.0, "neck_offplane_ratio": 0.2, "hold_s": 25.0}
    c.post("/api/sensor", json=reading)
    after = c.get("/api/sensor").json()
    assert after["seq"] == 1 and after["sensor"] == {**reading, **NEW_NULLS} and after["visit_day"] == VISITS[-1]["visit_day"]
    assert after["received_at"] is not None


def test_mock_forecast():
    out = client().post("/api/forecast", json={"visits": VISITS[:2]}).json()
    assert (out["model"], out["as_of_day"], out["synthetic_data"]) == ("mock", 90, True)
    assert "→" in out["drivers"][1]["text"]  # fixtures are UTF-8 on every OS, not the locale encoding


def test_real_model_forecast_and_bad_input(model):
    c = client(model)
    out = c.post("/api/forecast", json={"visits": VISITS[:2]}).json()
    assert out["model"] == "landmark-weibull-v1" and out["nutrition"]["median_days"] > 0
    assert c.post("/api/forecast", json={"visits": []}).status_code == 422
    other = dict(VISITS[1], patient_id="S0002")
    assert c.post("/api/forecast", json={"visits": [VISITS[0], other]}).status_code == 422


def test_cors_for_the_app():
    r = client().get("/api/health", headers={"Origin": "http://localhost:5173"})
    assert r.headers["access-control-allow-origin"] == "http://localhost:5173"


def test_cors_for_the_sensor_page():
    r = client().get("/api/health", headers={"Origin": "http://localhost:5175"})
    assert r.headers["access-control-allow-origin"] == "http://localhost:5175"


def test_left_right_and_voice_measures():
    c = client()
    full = {"neck_peak_vel_dps": 99.0, "neck_smoothness": -5.0, "neck_offplane_ratio": 0.1, "hold_s": 30.0,
            "turn_peak_vel_dps": 85.0, "turn_smoothness": -6.2, "turn_offplane_ratio": 0.15,
            "ddk_rate": 3.4, "ddk_irregularity": 0.21}
    assert c.post("/api/sensor", json=full).json() == {"ok": True}
    assert c.get("/api/sensor").json()["sensor"] == full
    assert c.get("/api/patients/S0001").json()["visits"][-1]["sensor"] == full
    # a client that only has the voice test (or only the old four fields) is fine too
    assert c.post("/api/sensor", json={"ddk_rate": 2.1, "ddk_irregularity": 0.4}).json() == {"ok": True}
    only_voice = c.get("/api/sensor").json()["sensor"]
    assert only_voice["ddk_rate"] == 2.1 and only_voice["neck_peak_vel_dps"] is None
    # implausible values and unknown fields are still refused
    assert c.post("/api/sensor", json={"ddk_rate": 500.0}).status_code == 422
    assert c.post("/api/sensor", json={"ddk_irregularity": -1.0}).status_code == 422
    assert c.post("/api/sensor", json={"voice_score": 1.0}).status_code == 422


def test_forecast_accepts_visits_that_carry_the_new_measures(model):
    """The dashboard sends the visits, sensor included, to /api/forecast: the schema must take the new fields."""
    c = client(model)
    visits = json.loads(json.dumps(VISITS))
    visits[-1]["sensor"] = {**visits[-1]["sensor"], "turn_peak_vel_dps": 80.0, "turn_smoothness": -6.0,
                            "turn_offplane_ratio": 0.2, "ddk_rate": 3.0, "ddk_irregularity": 0.3}
    r = c.post("/api/forecast", json={"visits": visits})
    assert r.status_code == 200, r.text[:200]
    plain = c.post("/api/forecast", json={"visits": VISITS}).json()
    assert r.json()["nutrition"] == plain["nutrition"]  # research measures are not model inputs


def test_model_voice_results():
    out = client().get("/api/model/voice").json()
    hub = out["models"]["hubert"]["als_vs_healthy"]
    assert hub["n"] == 153 and hub["positives"] == 102
    assert 0.5 < hub["ssl"]["auc"] <= 1 and hub["gap_ssl_minus_hand_ddk"]["ci95"][0] > 0
    assert "subjects" not in json.dumps(out).replace("subjects_with_audio", "")  # aggregates only
