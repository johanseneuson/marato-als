"""ALS Compass API (memory/CONTRACT.md). Serves synthetic patients only; real data never leaves data/.

    python -m api.main                  # http://localhost:8000
    python -m api.main --host 0.0.0.0   # also reachable from a phone on the same network (NeckSense)
"""
from __future__ import annotations

import argparse
import json
from datetime import datetime, timezone
from pathlib import Path

import re

from fastapi import FastAPI, HTTPException, Query
from fastapi.responses import FileResponse
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, ConfigDict

from core import summaries
from core.forecast import load_model
from core.schema import ALSFRS_ITEMS
from core.synth import load_visits

ROOT = Path(__file__).resolve().parent.parent
FIXTURES = ROOT / "fixtures"
MODELS = ROOT / "data" / "models"
FIGURES = ROOT / "paper" / "figures"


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


class SummaryIn(BaseModel):
    forecast: dict
    lang: str = "en"


def load_patients() -> dict[str, list[dict]]:
    """The synthetic cohort if generated, else the committed fixture; the demo patient always comes first."""
    demo = json.loads((FIXTURES / "patient_example.json").read_text(encoding="utf-8"))
    patients = {demo["patient_id"]: demo["visits"]}
    cohort = ROOT / "data" / "processed" / "synth_visits.parquet"
    if cohort.exists():
        visits = [v.to_dict() for v in load_visits(cohort)]
    else:
        small = json.loads((FIXTURES / "synth_small.json").read_text(encoding="utf-8"))
        visits = [v for p in small["patients"] for v in p["visits"]]
    for v in visits:
        if v["patient_id"] != demo["patient_id"]:
            patients.setdefault(v["patient_id"], []).append(v)
    return patients


def create_app(model=None, patients: dict[str, list[dict]] | None = None) -> FastAPI:
    patients = load_patients() if patients is None else patients
    current = {"patient_id": next(iter(patients), None)}  # the patient on screen, for sensor readings
    latest = {"seq": 0, "patient_id": None, "received_at": None}  # last NeckSense reading, for the live dashboard
    app = FastAPI(title="ALS Compass API (research prototype)")
    app.add_middleware(CORSMiddleware, allow_methods=["*"], allow_headers=["*"],
                       allow_origin_regex=r"http://(localhost|127\.0\.0\.1)(:\d+)?")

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
    def forecast(body: ForecastIn, lang: str = Query("en", pattern="^(en|es|ca)$")) -> dict:
        out = _forecast(body)
        if lang != "en":  # fast template notes; POST /api/summary asks Claude
            out |= summaries.template(out, lang)
        return out

    def _forecast(body: ForecastIn) -> dict:
        visits = sorted((v.model_dump() for v in body.visits), key=lambda v: v["visit_day"])
        if not visits:
            raise HTTPException(422, "visits is empty")
        if len({v["patient_id"] for v in visits}) > 1:
            raise HTTPException(422, "visits must belong to one patient")
        for v in visits:
            v["alsfrs"] = {q: v["alsfrs"].get(q) for q in ALSFRS_ITEMS}
        current["patient_id"] = visits[-1]["patient_id"]
        if model is None:
            mock = json.loads((FIXTURES / "forecast_example.json").read_text(encoding="utf-8"))
            return mock | {"patient_id": visits[-1]["patient_id"], "as_of_day": visits[-1]["visit_day"],
                           "model": "mock"}
        if visits[-1]["days_since_onset"] is None or visits[-1]["age"] is None:
            raise HTTPException(422, "age and days_since_onset are required")
        return model.predict(visits)

    @app.post("/api/summary")
    def summary(body: SummaryIn) -> dict:
        if body.lang not in summaries.LANGS:
            raise HTTPException(422, f"lang must be one of {summaries.LANGS}")
        try:
            return summaries.summarize(body.forecast, body.lang)
        except (KeyError, TypeError) as e:
            raise HTTPException(422, f"not a forecast: missing {e}") from e

    @app.get("/api/model")
    def model_card() -> dict:
        """Validation numbers written by `python -m core.forecast train` (real PRO-ACT preferred over synthetic)."""
        for name in ("proact", "synth"):
            path = MODELS / f"metrics_{name}.json"
            if path.exists():
                return json.loads(path.read_text(encoding="utf-8"))
        raise HTTPException(404, "no model card yet: run `python -m core.forecast train --data proact` (or synth)")

    @app.get("/api/model/figure/{name}")
    def model_figure(name: str):
        path = FIGURES / name
        if not re.fullmatch(r"[a-z0-9_]+\.png", name) or not path.exists():
            raise HTTPException(404, "no such figure")
        return FileResponse(path, media_type="image/png")

    @app.post("/api/sensor")
    def sensor(body: SensorIn) -> dict:
        pid = current["patient_id"]
        visits_of(pid)[-1]["sensor"] = body.model_dump()
        latest.update(seq=latest["seq"] + 1, patient_id=pid,
                      received_at=datetime.now(timezone.utc).isoformat(timespec="seconds"))
        return {"ok": True}

    @app.get("/api/sensor")
    def sensor_latest() -> dict:
        """What the dashboard polls during a live neck test: seq goes up by one with every POST /api/sensor."""
        pid = current["patient_id"] if latest["patient_id"] is None else latest["patient_id"]
        last = visits_of(pid)[-1] if pid is not None else {}
        return {"seq": latest["seq"], "patient_id": pid, "visit_day": last.get("visit_day"),
                "sensor": last.get("sensor"), "received_at": latest["received_at"]}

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
