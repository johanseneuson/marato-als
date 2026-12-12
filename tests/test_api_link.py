"""Demo link between the phone app and a patient: random code, tests kept per patient."""
import json

from fastapi.testclient import TestClient

from api.links import Links
from api.main import FIXTURES, create_app

VISITS = json.loads((FIXTURES / "patient_example.json").read_text(encoding="utf-8"))["visits"]


def app(links=None):
    return TestClient(create_app(None, {"S0001": [dict(v) for v in VISITS], "S0002": [dict(VISITS[0], patient_id="S0002")]},
                                 links))


def test_a_test_sent_with_a_code_goes_to_that_patient():
    c = app()
    code = c.post("/api/patients/S0002/code").json()["code"]
    assert len(code) == 6 and code.isdigit()
    assert c.post("/api/patients/S0002/code").json()["code"] == code  # stays the same
    assert c.post("/api/link", json={"code": code}).json() == {"patient_id": "S0002"}
    c.get("/api/patients/S0001")  # another patient is on screen
    assert c.post("/api/sensor", json={"code": code, "ddk_rate": 4.0}).json() == {"ok": True}
    tests = c.get("/api/patients/S0002/tests").json()["tests"]
    assert [t["sensor"]["ddk_rate"] for t in tests] == [4.0] and tests[0]["synthetic"] is False
    assert c.get("/api/patients/S0001/tests").json() == {"code": None, "tests": []}


def test_unknown_code_is_refused():
    c = app()
    wrong = "000000"
    assert c.post("/api/link", json={"code": wrong}).status_code == 404
    assert c.post("/api/sensor", json={"code": wrong, "hold_s": 1.0}).status_code == 404
    assert c.post("/api/sensor", json={"code": "abc", "hold_s": 1.0}).status_code == 422


def test_new_patient_and_restart(tmp_path):
    path = tmp_path / "links.json"
    c = app(Links(path))
    made = c.post("/api/new-patients").json()
    assert made["patient_id"] == "N001" and c.get("/api/new-patients").json() == ["N001"]
    assert c.get("/api/patients/N001").json() == {"visits": []}
    c.post("/api/sensor", json={"code": made["code"], "hold_s": 12.0})
    assert c.get("/api/sensor").json()["sensor"]["hold_s"] == 12.0
    again = app(Links(path))
    assert again.get("/api/patients/N001/tests").json()["code"] == made["code"]
    assert again.get("/api/patients/N001/tests").json()["tests"][0]["sensor"]["hold_s"] == 12.0


def test_delete_only_app_patients():
    c = app()
    first, second = c.post("/api/new-patients").json(), c.post("/api/new-patients").json()
    c.post("/api/sensor", json={"code": first["code"], "hold_s": 3.0})
    assert c.delete("/api/patients/N001").json() == {"ok": True}
    assert c.get("/api/new-patients").json() == [second["patient_id"]]
    assert c.post("/api/link", json={"code": first["code"]}).status_code == 404
    assert c.get("/api/patients/N001").status_code == 404
    assert c.get("/api/sensor").status_code == 200
    assert c.post("/api/new-patients").json()["patient_id"] == "N003"  # N002 is not reused
    assert c.delete("/api/patients/S0001").status_code == 403
    assert c.delete("/api/patients/N999").status_code == 404
