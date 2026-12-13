import json

import pytest

from api.main import FIXTURES
from core import summaries

FORECAST = json.loads((FIXTURES / "forecast_example.json").read_text())


@pytest.mark.parametrize("lang", summaries.LANGS)
def test_template_uses_only_forecast_numbers(lang):
    out = summaries.template(FORECAST, lang)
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
