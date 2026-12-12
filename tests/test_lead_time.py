import numpy as np
import pandas as pd

from core.forecast import GRID
from core.lead_time import act_days, summarise, warnings


def test_act_days_matches_threshold():
    s = np.exp(-GRID / 1000.0)[None, :]  # P(neither) = exp(-t/1000): 25% risk at t = 1000 ln(4/3) = 287.7
    assert act_days(s, 0.25)[0] == 290  # first GRID day (10-day steps) at or past the threshold
    assert act_days(s, 0.05)[0] < act_days(s, 0.25)[0]


def test_warnings_lead_time_and_false_warning():
    rows = pd.DataFrame({"patient_id": ["A", "A", "A", "B", "B", "C", "C"],
                         "visit_day": [0, 90, 180, 0, 90, 0, 90],
                         "next_day": [90, 180, np.nan, 90, np.nan, 90, np.nan]})
    pts = pd.DataFrame({"first_day": [0, 0, 0], "event_day": [270.0, np.inf, 100.0],
                        "reached": [True, False, True]}, index=pd.Index(["A", "B", "C"], name="patient_id"))
    # A: act-before far away at day 0, inside the next gap at day 90 → warned at 90, lead 180 days.
    # B: event-free, warned at day 0 → false warning. C: warning only at day 90, not before the event (day 100)?
    #    day 90 < 100 so it counts, but C's day-90 row has no next visit → no warning → missed.
    act_abs = np.array([500, 150, 200, 50, 900, 400, 95], float)
    w = warnings(rows, pts, act_abs)
    assert w.loc["A", "warn_day"] == 90 and w.loc["A", "lead_days"] == 180
    assert w.loc["B", "warned"] and not w.loc["C", "warned"]
    s = summarise(w)
    assert s["warned_before_event_pct"] == 50 and s["false_warning_pct"] == 100 and s["lead_days_median"] == 180
