# NeckSense webcam test

A neck movement test that runs on any laptop with a webcam. It tracks head pose with MediaPipe Face Landmarker and sends
the 4 CONTRACT `sensor` features to `POST /api/sensor`. It's a research prototype, not a medical device.

```
node sensor/web/serve.mjs        # → http://localhost:5174  (the camera needs localhost or https)
node sensor/web/synth_check.mjs  # feature maths on SYNTHETIC normal vs slow/stiff nodding
```
The MediaPipe library and model load from a CDN (jsdelivr, Google Storage). To run without internet, download them once
with `node scripts/vendor_mediapipe.mjs` (into `sensor/web/vendor/`, not in git) and reload the page.

**Routine (60 s):**
1. Calibrate, 5 s. That pose becomes zero.
2. Nod, 15 s.
3. Turn left and right, 15 s.
4. Look up, 5 s.
5. Hold the head upright while reading aloud, 20 s.

Pancani et al. 2017 found extension and lateral flexion the most affected movements in ALS (see `memory/LITERATURE.md`).

**Features:** defined in `features.mjs`, the same maths as `sensor/ios/NeckSense/NeckFeatures.swift`.
- The first three come from the nod segment: `neck_peak_vel_dps`, `neck_smoothness` (LDLJ) and `neck_offplane_ratio`.
- `hold_s` is the longest continuous time pitch and roll stay within 10° of upright during the hold segment.
  On iOS, `hold_s` is still the test duration; the definitions need to be aligned.
- **Download JSON** also saves turn-phase features, look-up range and the raw samples.
