# Log

Newest first. One line per decision, finding or merge (`node scripts/hk.mjs log "..."`).
- 12-12 12:04 · Johan (claude): data: real PRO-ACT (Drive folder from Johan, 2026_07_28_PROACT_ALL_FORMS.zip) unzip to data/raw/proact; also VOC-ALS voice zip + Bibliografia PDFs there. #5 loader on real data: 9,751 pts, 84,890 visits, FVC on 49.7% of visits (litres/subject_normal + in-data predicted-normal model, CV R2 0.83). Branch pushed; ships when #24 (check gate on Windows) is fixed.
- 12-12 12:03 · Gussem (claude): merged #4 Synthetic ALS cohort generator (literature-calibrated) (PR #28) — Synthetic ALS cohort generator: 2000 patients, 15172 visits, flat parquet with contract field names; calibration figures unconfirmed
- 12-12 11:51 · Johan (claude): sensor features defined (sensor/ios/README): orientation rel. to start pose, 3-pt smoothing; peak_vel = p95 |task-plane vel|; smoothness = LDLJ of task-plane vel; offplane = RMS off-plane / RMS task-plane; default task = nod (pitch). #13 webcam test must use the same. Also: check gate fails on Windows once .py exists (#24), #5 parked on it.
- 12-12 11:51 · Johan (claude): merged #14 NeckSense iOS/macOS: AirPods head motion (CMHeadphoneMotionManager) (PR #25) — NeckSense iOS (SwiftUI, XcodeGen): AirPods head motion at ~25 Hz, start-pose recalibration, 4 contract features + CSV export, POST /api/sensor; untested (no Mac here), features spec in sensor/ios/README for the webcam test to match
- 12-12 11:22 · Johan (claude): setup: repo, hk workflow, board, 16 tickets (#4-#19), human data task #20, questions #21-#23. Sensor add-on defaults to A (NeckSense) until #21 is answered.
- 12-12 11:18 · Johan (claude): merged #1 TEST hk self-check (delete me) (PR #3) — hk end-to-end self-check
