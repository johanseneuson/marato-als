import json
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient

from api.main import FIXTURES, create_app
from core import summaries

FORECAST = json.loads((FIXTURES / "forecast_example.json").read_text())
VISITS = json.loads((FIXTURES / "patient_example.json").read_text())["visits"]


@pytest.fixture(autouse=True)
def no_key(monkeypatch):
    monkeypatch.delenv("ANTHROPIC_API_KEY", raising=False)
    monkeypatch.setattr(summaries, "load_env", lambda: None)
    summaries._cache.clear()


@pytest.mark.parametrize("lang", summaries.LANGS)
def test_template_uses_only_forecast_numbers(lang):
    out = summaries.summarize(FORECAST, lang)
    assert out["source"] == "template" and out["lang"] == lang
    allowed = summaries.facts(FORECAST, lang)
    assert summaries.grounded(out["summary_clinician"], allowed)
    assert summaries.numbers(out["summary_family"]) == set()


def test_facts_content():
    en = " ".join(summaries.facts(FORECAST, "en"))
    assert "median 2 months (80% range 1 month to 5 months)" in en  # 75, 30, 150 days
    assert "first: 18%" in en and "within 2 months" in en and "45 days sooner" in en


def test_met_events():
    met = FORECAST | {"nutrition": {"median_days": 0, "p10_days": 0, "p90_days": 0, "curve": [[0, 0.0]]},
                      "act_before_day": 0, "drivers": []}
    out = summaries.template(met, "ca")
    assert "ja assolit" in out["summary_clinician"] and "ara" in out["summary_clinician"]
    assert "Probabilitat" not in out["summary_clinician"]


def test_grounded():
    allowed = ["median 7 months (80% range 4 to 11)", "first: 18%"]
    assert summaries.grounded("NIV in about 7 months; 18% chance", allowed)
    assert not summaries.grounded("NIV in about 8 months", allowed)
    assert summaries.grounded("4,0 to 11", allowed)


def fake_client(text, stop="end_turn"):
    calls = []

    class Messages:
        def create(self, **kw):
            calls.append(kw)
            return SimpleNamespace(stop_reason=stop, content=[SimpleNamespace(type="text", text=text)])

    class Client:
        def __init__(self, **kw):
            self.beta = SimpleNamespace(messages=Messages())

    return Client, calls


def test_claude_path_and_number_guard(monkeypatch):
    import anthropic

    monkeypatch.setenv("ANTHROPIC_API_KEY", "test")
    good = json.dumps({"clinician": "Nutritional threshold: median 2 months; breathing first 18%. Research prototype.",
                       "family": "Eating may get harder in the next few months."})
    client, calls = fake_client(good)
    monkeypatch.setattr(anthropic, "Anthropic", client)
    out = summaries.summarize(FORECAST, "es")
    assert out["source"] == "claude" and out["summary_family"].startswith("Eating")
    assert calls[0]["model"] == summaries.DEFAULT_MODEL and "Spanish" in calls[0]["system"]
    summaries.summarize(FORECAST, "es")
    assert len(calls) == 1  # cached

    summaries._cache.clear()
    invented = json.dumps({"clinician": "Gastrostomy within 3 weeks.", "family": "Soon."})
    monkeypatch.setattr(anthropic, "Anthropic", fake_client(invented)[0])
    assert summaries.summarize(FORECAST, "en")["source"] == "template"

    monkeypatch.setattr(anthropic, "Anthropic", fake_client(good, stop="refusal")[0])
    assert summaries.summarize(FORECAST, "en")["source"] == "template"


def test_api():
    c = TestClient(create_app(None, {"S0001": json.loads(json.dumps(VISITS))}))
    out = c.post("/api/forecast?lang=ca", json={"visits": VISITS}).json()
    assert out["summary_clinician"].startswith("Llindar nutricional")
    assert c.post("/api/forecast?lang=fr", json={"visits": VISITS}).status_code == 422
    s = c.post("/api/summary", json={"forecast": FORECAST, "lang": "es"}).json()
    assert s["source"] == "template" and s["summary_family"]
    assert c.post("/api/summary", json={"forecast": {}, "lang": "es"}).status_code == 422
    assert c.post("/api/summary", json={"forecast": FORECAST, "lang": "de"}).status_code == 422
