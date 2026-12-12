"""Visit record, exactly as in memory/CONTRACT.md. Missing values are None, never 0."""
from __future__ import annotations

from dataclasses import asdict, dataclass

ALSFRS_ITEMS = (
    "q1_speech", "q2_salivation", "q3_swallowing", "q4_handwriting", "q5_cutting", "q6_dressing",
    "q7_turning", "q8_walking", "q9_stairs", "q10_dyspnea", "q11_orthopnea", "q12_resp_insufficiency",
)
SENSOR_FIELDS = ("neck_peak_vel_dps", "neck_smoothness", "neck_offplane_ratio", "hold_s")


@dataclass
class Sensor:
    neck_peak_vel_dps: float | None = None
    neck_smoothness: float | None = None
    neck_offplane_ratio: float | None = None
    hold_s: float | None = None
    # Left-right head movement and the pa-ta-ka voice test, from the NeckSense phone app (CONTRACT.md). Optional and
    # not model inputs, so SENSOR_FIELDS (the flat synthetic columns) stays at the four neck fields above.
    turn_peak_vel_dps: float | None = None
    turn_smoothness: float | None = None
    turn_offplane_ratio: float | None = None
    ddk_rate: float | None = None
    ddk_irregularity: float | None = None


@dataclass
class Visit:
    patient_id: str
    synthetic: bool
    visit_day: int
    alsfrs: dict[str, int | None]
    alsfrs_total: int | None
    weight_kg: float | None
    weight_baseline_kg: float | None
    fvc_pct_pred: float | None
    onset: str | None  # "bulbar" | "spinal"
    age: int | None
    sex: str | None  # "F" | "M"
    days_since_onset: int | None
    sensor: Sensor | None = None

    def to_dict(self) -> dict:
        d = asdict(self)
        if d.get("sensor"):  # the optional phone-app measures are left out when not measured, as in older records
            d["sensor"] = {k: v for k, v in d["sensor"].items() if k in SENSOR_FIELDS or v is not None}
        return d

    @classmethod
    def from_dict(cls, d: dict) -> Visit:
        sensor = d.get("sensor")
        return cls(**{**d, "sensor": Sensor(**sensor) if sensor else None})
