from fastapi.testclient import TestClient

from api.main import create_app
from core.forecast import Forecaster
from core.landmark import build_landmarks
from core.synth import generate, to_frame


def patients(n):
    out = {}
    for v in generate(n, seed=11):
        out.setdefault(v.patient_id, []).append(v.to_dict())
    return out


def test_cohort_rows_match_the_forecast_and_are_computed_once():
    model = Forecaster().fit(build_landmarks(to_frame(generate(300, seed=4))), "synth")
    people = patients(5)
    broken = next(iter(patients(1).values()))
    people["BROKEN"] = [broken[0] | {"age": None, "days_since_onset": None, "patient_id": "BROKEN"}]
    app = create_app(model, people)
    app.state.cohort.wait()
    c = TestClient(app)
    page = c.get("/api/cohort").json()
    assert page["total"] == 6 and page["done"] + page["failed"] == 6
    first = page["rows"][0]
    one = c.post("/api/forecast", json={"visits": people[first["patient"]["patient_id"]]}).json()
    assert first["forecast"]["act_before_day"] == one["act_before_day"]
    assert first["forecast"]["niv"]["median_days"] == one["niv"]["median_days"]
    again = c.get(f"/api/cohort?offset={page['done'] - 1}").json()
    assert again["id"] == page["id"] and again["rows"] == page["rows"][-1:]


def test_cohort_does_not_move_the_current_patient():
    model = Forecaster().fit(build_landmarks(to_frame(generate(300, seed=4))), "synth")
    app = create_app(model, patients(3))
    c = TestClient(app)
    before = c.get("/api/sensor").json()["patient_id"]
    app.state.cohort.wait()
    c.get("/api/cohort")
    assert c.get("/api/sensor").json()["patient_id"] == before


def test_no_model_answers_404_so_the_page_falls_back():
    assert TestClient(create_app(None, patients(2))).get("/api/cohort").status_code == 404
