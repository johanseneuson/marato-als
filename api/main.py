"""ALS Compass API (memory/CONTRACT.md). Serves synthetic patients only; real data never leaves data/.

    python -m api.main                  # http://localhost:8000
    python -m api.main --host 0.0.0.0   # also reachable from a phone on the same network (NeckSense)
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, ConfigDict

from core.forecast import load_model
from core.schema import ALSFRS_ITEMS
from core.synth import load_visits

ROOT = Path(__file__).resolve().parent.parent
FIXTURES = ROOT / "fixtures"


class SensorIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    neck_peak_vel_dps: float | None = None
    neck_smoothness: float | None = None
    neck_offplane_ratio: float | None = None
    hold_s: float | None = None


class VisitIn(BaseModel):
    patient_id: str
    synthetic: bool
    visit_day: int
    alsfrs: dict[str, int | None]
    alsfrs_total: int | None = None
    weight_kg: float | None = None
    weight_baseline_kg: float | None = None
    fvc_pct_pred: float | None = None
    onset: str | None = None
    age: int | None = None
    sex: str | None = None
    days_since_onset: int | None = None
    sensor: SensorIn | None = None


class ForecastIn(BaseModel):
    visits: list[VisitIn]


def load_patients() -> dict[str, list[dict]]:
    """The synthetic cohort if generated, else the committed fixture; the demo patient always comes first."""
    demo = json.loads((FIXTURES / "patient_example.json").read_text())
    patients = {demo["patient_id"]: demo["visits"]}
    cohort = ROOT / "data" / "processed" / "synth_visits.parquet"
    if cohort.exists():
        visits = [v.to_dict() for v in load_visits(cohort)]
    else:
        small = json.loads((FIXTURES / "synth_small.json").read_text())
        visits = [v for p in small["patients"] for v in p["visits"]]
    for v in visits:
        if v["patient_id"] != demo["patient_id"]:
            patients.setdefault(v["patient_id"], []).append(v)
    return patients


def create_app(model=None, patients: dict[str, list[dict]] | None = None) -> FastAPI:
    patients = load_patients() if patients is None else patients
    current = {"patient_id": next(iter(patients), None)}  # the patient on screen, for sensor readings
    app = FastAPI(title="ALS Compass API (research prototype)")
    app.add_middleware(CORSMiddleware, allow_methods=["*"], allow_headers=["*"],
                       allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"])

    def visits_of(patient_id: str) -> list[dict]:
        if patient_id not in patients:
            raise HTTPException(404, f"unknown patient {patient_id}")
        return patients[patient_id]

    @app.get("/api/health")
    def health() -> dict:
        return {"ok": True, "model": "mock" if model is None else f"trained on {model.data}",
                "patients": len(patients)}

    @app.get("/api/patients")
    def list_patients() -> list[dict]:
        return [{"patient_id": pid, "synthetic": v[0]["synthetic"], "n_visits": len(v), "onset": v[0]["onset"]}
                for pid, v in patients.items()]

    @app.get("/api/patients/{patient_id}")
    def get_patient(patient_id: str) -> dict:
        visits = visits_of(patient_id)
        current["patient_id"] = patient_id
        return {"visits": visits}

    @app.post("/api/forecast")
    def forecast(body: ForecastIn) -> dict:
        visits = sorted((v.model_dump() for v in body.visits), key=lambda v: v["visit_day"])
        if not visits:
            raise HTTPException(422, "visits is empty")
        if len({v["patient_id"] for v in visits}) > 1:
            raise HTTPException(422, "visits must belong to one patient")
        for v in visits:
            v["alsfrs"] = {q: v["alsfrs"].get(q) for q in ALSFRS_ITEMS}
        current["patient_id"] = visits[-1]["patient_id"]
        if model is None:
            mock = json.loads((FIXTURES / "forecast_example.json").read_text())
            return mock | {"patient_id": visits[-1]["patient_id"], "as_of_day": visits[-1]["visit_day"],
                           "model": "mock"}
        if visits[-1]["days_since_onset"] is None or visits[-1]["age"] is None:
            raise HTTPException(422, "age and days_since_onset are required")
        return model.predict(visits)

    @app.post("/api/sensor")
    def sensor(body: SensorIn) -> dict:
        pid = current["patient_id"]
        visits_of(pid)[-1]["sensor"] = body.model_dump()
        return {"ok": True}

    return app


def _model_or_none():
    try:
        return load_model()
    except FileNotFoundError:
        return None


def main() -> None:
    import uvicorn

    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--host", default="127.0.0.1")
    ap.add_argument("--port", type=int, default=8000)
    args = ap.parse_args()
    uvicorn.run(create_app(_model_or_none()), host=args.host, port=args.port)


if __name__ == "__main__":
    main()
