"""Demo link between the phone app and a patient: a random 6-digit code and the tests sent with it.

The code carries no personal data and nothing else about the patient is stored here. This is not access control.
With a path the content survives a server restart (data/ is git-ignored); without one it stays in memory.
"""
from __future__ import annotations

import json
import os
import secrets
import threading
from pathlib import Path


class Links:
    def __init__(self, path: Path | None = None):
        self.path = path
        self.codes: dict[str, str] = {}        # code -> patient_id
        self.tests: dict[str, list[dict]] = {}  # patient_id -> tests, oldest first
        self.new: list[str] = []               # patients created for the app: no clinic visits yet
        self._lock = threading.RLock()
        if path and path.exists():
            saved = json.loads(path.read_text(encoding="utf-8"))
            self.codes, self.tests, self.new = saved["codes"], saved["tests"], saved["new"]

    def save(self) -> None:
        if not self.path:
            return
        with self._lock:
            self.path.parent.mkdir(parents=True, exist_ok=True)
            tmp = self.path.with_suffix(".tmp")
            tmp.write_text(json.dumps({"codes": self.codes, "tests": self.tests, "new": self.new}), encoding="utf-8")
            os.replace(tmp, self.path)

    def code_of(self, patient_id: str) -> str | None:
        return next((c for c, p in self.codes.items() if p == patient_id), None)

    def make_code(self, patient_id: str) -> str:
        """The patient's code, made on first use. Random, so it says nothing about the patient."""
        with self._lock:
            code = self.code_of(patient_id)
            while code is None:
                candidate = f"{secrets.randbelow(1_000_000):06d}"
                if candidate not in self.codes:
                    code = candidate
                    self.codes[code] = patient_id
                    self.save()
            return code

    def new_patient(self) -> str:
        with self._lock:
            patient_id = f"N{max((int(p[1:]) for p in self.new), default=0) + 1:03d}"  # still unique after a delete
            self.new.append(patient_id)
            self.save()
            return patient_id

    def delete(self, patient_id: str) -> None:
        """Forget a patient created for the app: their code stops working and their tests are gone."""
        with self._lock:
            self.new.remove(patient_id)
            self.codes = {c: p for c, p in self.codes.items() if p != patient_id}
            self.tests.pop(patient_id, None)
            self.save()

    def add_test(self, patient_id: str, received_at: str, sensor: dict, synthetic: bool = False) -> None:
        with self._lock:
            tests = self.tests.setdefault(patient_id, [])
            tests.append({"received_at": received_at, "synthetic": synthetic, "sensor": sensor})
            tests.sort(key=lambda t: t["received_at"])
            self.save()
