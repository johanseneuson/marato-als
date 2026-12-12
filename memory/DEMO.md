# DemoFair script: ALS Compass (3 min)

Sun 13 Dec, DemoFair 13:30. Jury criteria, equal weight: Technology, Idea & Innovation, Learning (+ design/usability).
Demos beat pitches, so we talk while the app runs. Every number below comes from `paper/results/` (T5–T8, T13).
Roles are suggestions; swap names freely. **Driver** = hands on the laptop. **Voice** = talks. **Mover** = does the neck test.

## Before the jury arrives (T−10 min)
- `node scripts/dev.mjs` → API :8000 + app :5173. Open the app full screen, with the demo patient selected and on visit 1.
- `node sensor/web/serve.mjs` → http://localhost:5174 in a second tab. Allow the camera once; good light on the Mover's face.
- iPhone with NeckSense + AirPods (Gússem), if it was tested on the device by then. Otherwise use the webcam only.
- Backup tab: the recorded video (see Fallbacks). Phone hotspot ready (eduroam blocks device-to-device).

## Script
| time | who | on screen | say (plain, no jargon) |
|---|---|---|---|
| 0:00 | Voice | patient list | "In ALS, two things decide quality and length of life: when to place a feeding tube, and when to start breathing support. Too late is dangerous. Guidelines say place the tube *before* breathing fails. Doctors have no tool that tells them which comes first, and when." |
| 0:20 | Driver | patient → visit 1, two forecast curves | "This is ALS Compass. From a normal clinic visit (the ALSFRS-R questionnaire, weight and lung function) it forecasts both: the feeding-tube window in blue, breathing support in orange, with a range, and the probability that breathing comes first." |
| 0:45 | Driver | **Replay** → visit 2, curves glide, previous forecast dashed | "Every visit updates it. Swallowing dropped from 3 to 2, so the tube window moved forward by N days. The panel says why in one line, for the neurologist, and in gentler words for the family." *(read N from the screen)* |
| 1:10 | Driver | the "act before" date | "This is the date by which to act: the first day the risk of either event passes 25%." |
| 1:20 | Mover + Driver | NeckSense tab, 60 s test (or 20 s of it) | "Neck weakness tracks breathing decline: in a 2026 study, people with weak neck flexors had FVC of 70% vs 87% predicted. So we measure neck movement with a webcam, or AirPods at home." Mover nods and turns. Features appear → **Send** → back to the app: the sensor values sit on the latest visit, the 3D head replays with ghost heads from earlier tests. |
| 2:05 | Voice | results slide or `paper/figures/baseline_vs_dynamic_proact.png` | "Trained and tested on PRO-ACT, the largest open ALS trial database: 9,751 patients, 84,890 visits. On patients the model never saw, updating at every visit beats predicting once: at follow-up visits the C-index is 0.81 vs 0.72 for feeding, and 0.78 vs 0.70 for breathing." |
| 2:30 | Voice | 3D body map | "Built in 24 hours by 5 people running a team of AI agents that claim tickets, test, and merge on their own, with us answering their questions. Every number is reproducible from the repo, and there's a short paper." |
| 2:50 | Voice | | "Research prototype. The events are proxies from scores, because PRO-ACT has no tube or ventilation dates. Next step: a clinic cohort with real dates." |

## Likely jury questions
- **"How good is it?"** The model has 0.80 C-index (nutrition) and 0.77 (NIV) on held-out PRO-ACT patients. At 180 days the AUC is 0.85 and 0.83. Brier at 365 days is 0.166 vs 0.249 for a no-information model (T7).
- **"Isn't that just Lizio et al.?"** Lizio 2026 predicts PEG within 6 months, once, in 263 patients. We forecast both outcomes over time, update at every visit, and give which-comes-first. At the first visit we tie a once-only model; the gain comes at later visits (T8).
- **"Proxy events?"** Nutrition = weight loss ≥ 10% (guideline trigger, cited by Lizio 2026) or swallowing ≤ 2. NIV = FVC < 50% (ventilatory-support threshold, Pavey 2026) or orthopnea / respiratory insufficiency ≤ 3. The item cut-offs are our assumption.
- **"Does the neck test work on patients?"** Not shown yet. The features follow Pancani et al. 2017 (velocity, smoothness, out-of-plane movement, ALS vs controls). Our check uses synthetic movement only. It's a feasibility prototype.
- **"Patient data?"** None in the demo. The demo patients are synthetic and labelled so; PRO-ACT stays local and is never committed.

## Fallbacks
- **Webcam fails or bad light:** skip the live test. Use the head replay from the demo fixture (synthetic neck tests at months 0 and 3) and say "here's a recorded test".
- **API down:** the app falls back to the fixtures automatically (`VITE_MOCK=1` behaviour). Keep talking.
- **Laptop dies:** play the backup video (record it Sat night: full 3-min run, screen + voice) from a phone.
- **No Wi-Fi:** everything runs locally except the MediaPipe CDN for the webcam test. Open the NeckSense tab once beforehand so the browser caches it.

## TODO before Sunday 11:00
- [ ] Record the backup video (human).
- [ ] Real feasibility run of the webcam test (#32): 3 normal + 3 slow/stiff runs.
- [ ] Rehearse twice with a timer; cut lines if over 3:00.
