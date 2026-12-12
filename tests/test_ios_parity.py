"""The iPhone app must compute the same numbers as the reference code on the same input (all inputs SYNTHETIC).

Neck features: NeckFeatures.swift against sensor/web/features.mjs. Syllables: Syllables.swift against core/vocals.py.
Needs swiftc (a Mac with Xcode) and node; skipped elsewhere.  `python -m tests.test_ios_parity` prints the differences.
"""
import json
import shutil
import subprocess
import tempfile
from pathlib import Path

import numpy as np
import pytest

from core.vocals import ddk_features

ROOT = Path(__file__).resolve().parent.parent
APP = ROOT / "sensor" / "ios" / "NeckSense"
NECK_KEYS = ("peak_vel_dps", "smoothness", "offplane_ratio", "hold_s")
AUDIO_KEYS = ("syllables", "ddk_rate", "ddk_irregularity")
WEB = """
import { movementFeatures, holdSeconds } from %s;
let input = "";
for await (const chunk of process.stdin) input += chunk;
console.log(JSON.stringify(JSON.parse(input).neck.map((c) => {
  const f = movementFeatures(c.move, c.plane);
  return f && c.hold.length >= 20 ? { ...f, hold_s: holdSeconds(c.hold) } : null;  // the app also needs a hold step
})));
"""


def head_samples(rng, seconds, hz, amplitude, plane, noise, offset=0.0):
    """A synthetic head movement on an uneven time grid; `offset` near 180 makes the angle wrap around."""
    t = np.cumsum(rng.uniform(0.7, 1.3, int(seconds * hz)) / hz)
    main = amplitude * np.sin(2 * np.pi * rng.uniform(0.2, 1.2) * t) + rng.normal(0, noise, len(t))
    others = [rng.uniform(0, 0.25) * main + rng.normal(0, noise, len(t)) for _ in range(2)]
    pitch, yaw, roll = (main, others[0], others[1]) if plane == "pitch" else (others[0], main, others[1])
    yaw = (yaw + offset + 180) % 360 - 180
    return [dict(t=float(a), pitch=float(b), yaw=float(c), roll=float(d)) for a, b, c, d in zip(t, pitch, yaw, roll)]


def neck_cases(rng):
    cases = []
    for i in range(60):
        plane, hz = ("pitch", "yaw")[i % 2], (25, 50)[(i // 2) % 2]
        cases.append(dict(plane=plane,
                          move=head_samples(rng, rng.uniform(3, 15), hz, rng.uniform(5, 50), plane, rng.uniform(0, 1.5),
                                            offset=179.0 if i % 10 == 9 else 0.0),
                          hold=head_samples(rng, 20, hz, rng.uniform(1, 16), "pitch", rng.uniform(0, 2))))
    short = head_samples(rng, 1, 25, 20, "pitch", 0.5)  # too short: both must refuse
    cases.append(dict(plane="pitch", move=short, hold=short))
    return cases


def audio_cases(rng):
    cases = []
    for i in range(45):
        sr = (8000, 16000, 48000)[i % 3]
        rate, n = rng.uniform(1, 7), int(rng.integers(2, 20))
        times = 0.3 + np.arange(n) / rate + rng.normal(0, rng.uniform(0, 0.2) / rate, n)
        x = rng.normal(0, rng.uniform(0.001, 0.05), int(sr * (times.max() + 0.6)))
        burst = np.sin(2 * np.pi * 150 * np.arange(int(0.08 * sr)) / sr) * np.hanning(int(0.08 * sr))
        for t in times:
            j = int(max(t, 0) * sr)
            x[j:j + len(burst)] += burst[: len(x) - j] * rng.uniform(0.3, 1)
        cases.append(dict(sampleRate=sr, samples=np.round(np.clip(x, -1, 1), 5).tolist()))
    cases.append(dict(sampleRate=8000, samples=[0.0] * 16000))  # silence
    return cases


def run(cmd, data=None):
    return subprocess.run(cmd, input=data, capture_output=True, text=True, check=True).stdout


def compare(seed=0):
    rng = np.random.default_rng(seed)
    cases = dict(neck=neck_cases(rng), audio=audio_cases(rng))
    data = json.dumps(cases)
    with tempfile.TemporaryDirectory() as tmp:
        exe = str(Path(tmp) / "ios_parity")
        run(["swiftc", "-O", "-parse-as-library", "-o", exe, str(APP / "NeckFeatures.swift"), str(APP / "Syllables.swift"),
             str(ROOT / "tests" / "fixtures" / "ios_parity.swift")])
        app = json.loads(run([exe], data))
    web = json.loads(run(["node", "--input-type=module", "-e",
                          WEB % json.dumps((ROOT / "sensor" / "web" / "features.mjs").as_uri())], data))
    python = []
    for c in cases["audio"]:
        x = np.array(c["samples"])
        f = ddk_features(x / (np.abs(x).max() or 1), c["sampleRate"])
        python.append({k: None if np.isnan(f[k]) else float(f[k]) for k in AUDIO_KEYS})

    def differences(ours, reference, keys):
        out = {k: 0.0 for k in keys}
        for a, b in zip(ours, reference, strict=True):
            assert (a is None) == (b is None), (a, b)
            for k in keys if a is not None else ():
                assert (a[k] is None) == (b[k] is None), (k, a, b)
                if a[k] is not None:
                    out[k] = max(out[k], abs(a[k] - b[k]))
        return out

    return dict(neck_cases=len(cases["neck"]), neck_refused=sum(a is None for a in app["neck"]),
                neck_max_abs_diff=differences(app["neck"], web, NECK_KEYS),
                audio_cases=len(cases["audio"]), audio_with_rate=sum(a["ddk_rate"] is not None for a in app["audio"]),
                audio_max_abs_diff=differences(app["audio"], python, AUDIO_KEYS))


@pytest.mark.skipif(not (shutil.which("swiftc") and shutil.which("node")), reason="needs swiftc (Xcode) and node")
def test_app_matches_reference():
    r = compare()
    assert r["neck_refused"] == 1 and r["audio_with_rate"] >= 30
    assert max(r["neck_max_abs_diff"].values()) < 1e-6, r
    assert max(r["audio_max_abs_diff"].values()) < 1e-9, r


if __name__ == "__main__":
    print(json.dumps(compare(), indent=1))
