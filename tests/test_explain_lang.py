"""#309: the 'what changed' notes follow the chosen language."""
from core.explain import _text, localize


def test_text_in_three_languages():
    assert _text("q3_swallowing", 4, 3, None, "en") == "Swallowing score dropped 4→3"
    assert _text("q3_swallowing", 4, 3, None, "ca") == "Puntuació de deglució ha baixat 4→3"
    assert _text("fvc_pct_pred", 70, 80, None, "es") == "CVF (% del teórico) subió 70→80"
    assert _text("weight_kg", 70, 68.5, 6.0, "es") == "Ha perdido 1.5 kg desde la última visita (6% por debajo del inicio)"
    assert _text("weight_kg", 70, 68.5, 6.0, "xx").startswith("Lost 1.5 kg")


def test_localize_returns_new_dicts():
    d = [{"feature": "respiratory", "before": 12.0, "after": 10.0, "loss_pct": None, "effect_days": -20,
          "text": "Respiratory subscore dropped 12→10"}]
    ca = localize(d, "ca")
    assert ca[0]["text"] == "Subescala respiratòria ha baixat 12→10"
    assert d[0]["text"] == "Respiratory subscore dropped 12→10"  # cached forecast is not touched
    assert localize([{"feature": "x", "text": "fixture"}], "ca")[0]["text"] == "fixture"


def test_api_drivers_follow_lang():
    import json

    from fastapi.testclient import TestClient

    from api.main import FIXTURES, create_app
    from core.forecast import Forecaster
    from core.landmark import build_landmarks
    from core.synth import generate, to_frame
    vs = json.loads((FIXTURES / "patient_example.json").read_text(encoding="utf-8"))["visits"]
    pid = vs[0]["patient_id"]
    model = Forecaster().fit(build_landmarks(to_frame(generate(300, seed=4))), "synth")
    c = TestClient(create_app(model, {pid: vs}))
    body = {"visits": vs}
    en = c.post("/api/forecast", json=body).json()["drivers"]
    ca = c.post("/api/forecast?lang=ca", json=body).json()["drivers"]
    en2 = c.post("/api/forecast", json=body).json()["drivers"]
    assert [d["text"] for d in en] == [d["text"] for d in en2]
    assert en and en[0]["text"] != ca[0]["text"]
    assert [d["text"] for d in en] != [d["text"] for d in ca]
