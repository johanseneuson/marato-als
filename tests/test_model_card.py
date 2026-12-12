import json

from fastapi.testclient import TestClient

import api.main as api_main
from api.main import create_app


def test_model_card_served_from_metrics_json(tmp_path, monkeypatch):
    c = TestClient(create_app(None, {}))
    monkeypatch.setattr(api_main, "MODELS", tmp_path)
    assert c.get("/api/model").status_code == 404
    (tmp_path / "metrics_synth.json").write_text(json.dumps({"data": "synth", "synthetic": True}))
    assert c.get("/api/model").json()["data"] == "synth"
    (tmp_path / "metrics_proact.json").write_text(json.dumps({"data": "proact", "synthetic": False}))
    assert c.get("/api/model").json()["data"] == "proact"  # real data preferred


def test_model_figure_whitelist(tmp_path, monkeypatch):
    c = TestClient(create_app(None, {}))
    monkeypatch.setattr(api_main, "FIGURES", tmp_path)
    (tmp_path / "calibration_synth.png").write_bytes(b"\x89PNG\r\n")
    r = c.get("/api/model/figure/calibration_synth.png")
    assert r.status_code == 200 and r.headers["content-type"] == "image/png"
    assert c.get("/api/model/figure/missing.png").status_code == 404
    assert c.get("/api/model/figure/..%2Fmain.tex").status_code == 404


def test_write_model_card(tmp_path, monkeypatch):
    import pandas as pd

    from core import forecast

    monkeypatch.setattr(forecast, "ROOT", tmp_path)
    lm = pd.DataFrame({"patient_id": ["a", "a", "b", "c"]})
    path = forecast.write_model_card("synth", lm, lm[lm.patient_id != "c"], lm[lm.patient_id == "c"],
                                     {"nutrition": {}, "niv": {}, "which_first": {}})
    card = json.loads(path.read_text())
    assert card["synthetic"] and card["cohort"] == {"patients": 3, "landmark_rows": 4, "train_patients": 2,
                                                    "test_patients": 1}
    assert card["calibration_figure"] == "calibration_synth.png" and len(card["limitations"]) >= 3
