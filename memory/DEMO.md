# DemoFair script: ALS Compass (3 min) · v2

Sun 13 Dec, DemoFair 13:30. Jury criteria, equal weight: Technology, Idea & Innovation, Learning (+ design/usability).
Demos beat pitches, so we talk while the app runs. Every number below comes from `paper/results/` (T7, T8, T54, T71, T72).
Roles are suggestions. **Driver** = hands on the laptop. **Voice** = talks. **Mover** = does the neck test on a phone.

## Before the jury arrives (T−15 min)
1. `node scripts/dev.mjs` → app http://localhost:5173, API :8000, NeckSense at http://localhost:5173/necksense/.
2. Model page numbers: once on the demo laptop, `python -m core.forecast train --data proact` (writes
   `data/models/metrics_proact.json`; needs the local PRO-ACT copy). Without it the page says how to create it.
3. Phone access: `cloudflared tunnel --url http://localhost:5173` → copy the `https://….trycloudflare.com` URL.
   Open `<url>/necksense/` on the Mover's phone, allow the front camera once.
4. `node scripts/demo_check.mjs <tunnel url>` → every row PASS (WARN is OK if you know why). Use `--no-write` if you
   don't want a test reading attached to the demo patient.
5. App full screen, demo patient **S0001** selected, replay on visit 1. Board in a spare tab: `node board/serve.mjs`
   → http://localhost:8787/workshop.

## Script
| time | who | on screen | say (plain, no jargon) |
|---|---|---|---|
| 0:00 | Voice | patient list | "In ALS, two decisions shape quality and length of life: when to place a feeding tube, and when to start breathing support. Place the tube too late and it's risky. Guidelines say: before breathing fails. Doctors have no tool that says which comes first, and when." |
| 0:20 | Driver | S0001, visit 1, two forecast curves | "ALS Compass reads a normal clinic visit (the ALSFRS-R questionnaire, weight, lung function) and forecasts both: the feeding-tube window in blue, breathing support in orange, with a range, the chance that breathing comes first, and an act-before date." |
| 0:40 | Driver | **Replay** → visits 2 and 3, curves glide, previous forecast dashed | "Every visit updates it. Here swallowing dropped, so the tube window moved forward by N days, and the panel says why: one note for the neurologist, a gentler one for the family." *(read N from the screen)* |
| 1:00 | Mover | phone: `<tunnel>/necksense/`, 20 s of the test | "Neck weakness goes with breathing decline. So we measure head movement with any phone or laptop camera: speed, smoothness, wobble, how long the head stays up." Mover nods and turns, then taps **Send**. |
| 1:25 | Driver | dashboard, by itself: **"New sensor reading ✓"**, sensor card glows | "No refresh, no typing: the reading arrived on the clinic screen, next to the forecast. The model does not use it yet, because no ALS cohort has both; that is the study this enables. The 3D head replays today's test against ghost heads from earlier visits." |
| 1:45 | Driver | passive card → **▶ Play the month** | "Next step: the AirPods people already wear. Every day we compare head turns with the person's own baseline. Watch: from day 30 movement slowly declines… alert on day 50 → *take the 60-second neck test*. That closes the loop back to what you just saw. This part is simulated, and labelled so." |
| 2:10 | Driver | sidebar **Model validation** | "Is it any good? Trained and tested on PRO-ACT, the largest open ALS trial database, 9,751 patients. On patients it never saw, updating at every visit beats predicting once: C-index 0.81 vs 0.71 for the tube, 0.78 vs 0.70 for breathing. Which-comes-first: AUC 0.80." |
| 2:35 | Voice | board `/workshop` tab | "We built this since Saturday morning: 5 people, each running several AI agents that claim tickets, test and merge on their own. 34 merged changes in the first two hours. We answered their questions." |
| 2:50 | Voice | back to the app | "Research prototype: the events are proxies from scores, because PRO-ACT has no tube or ventilation dates. Next: a clinic cohort with real dates." |

**Over time?** Cut the 3D sentence at 1:25 and the ghost heads. Never cut the validation numbers or the caveat.

**Where method answers live (IDIBELL's 6 questions + Belanche's 4 pitfalls):** in the app, sidebar **Model validation** shows the patient split, calibration plot, outcome definitions and limitations, while **Replay** shows landmark time-zero updating and competing-risks which-first; full numbers and caveats live in `paper/main.tex`, `paper/results/` (T5, T7, T71, T72, T78, T79, T166, T168, T169, T194) and one-line jury answers in [PITCH.md](PITCH.md).

## Likely jury questions
- **"How good is it?"** Held-out PRO-ACT: C-index 0.80 (nutrition) and 0.77 (NIV); AUC at 180 days 0.85 and 0.83;
  Brier at 365 days 0.166 vs 0.249 with no model (T7). It gets better with each visit: C-index 0.76 → 0.82 (nutrition)
  and 0.73 → 0.79 (NIV) from visit 1 to visit 3+ (T72).
- **"Is 'which comes first' reliable?"** AUC 0.80 (95% CI 0.77–0.83) on held-out patients where the order is known.
  Calibrated on average: 52.0% predicted vs 54.2% observed. Bulbar onset: 34.4% predicted vs 33.1% observed (T71).
  Caveat: the order is unknown for 61% of visits (follow-up ended first), so the evaluated group is selected.
- **"Where does it fail?"** Bulbar onset is harder for the nutrition forecast (C-index 0.69 vs 0.81 spinal), and missing
  FVC hurts the breathing forecast (0.70 vs 0.77) (T72).
- **"Isn't that just Lizio et al.?"** Lizio 2026 predicts PEG within 6 months, once, in 263 patients. We forecast both
  outcomes over time, update at every visit and give which-comes-first. At the first visit we tie a once-only model;
  the gain comes from updating (T8).
- **"Proxy events?"** Nutrition = weight loss ≥ 10% (guideline trigger, cited by Lizio 2026) or swallowing ≤ 2.
  NIV = FVC < 50% (Pavey 2026) or orthopnea / respiratory insufficiency ≤ 3. The item cut-offs are our assumption.
- **"Does the neck test work on patients?"** Not shown. The features follow Pancani et al. 2017 (ALS vs controls).
  We checked the maths on synthetic movement only (T13). It's a feasibility prototype.
- **"Won't passive monitoring cry wolf?"** In simulation, about 2 false alerts per person-year at the default threshold,
  0.6 at the stricter one (h = 8), which still catches a 2%-per-week decline in about 1.5 months (T54). An alert only
  asks for a 60-second test, not a hospital visit. Whether everyday head turns decline in ALS is unknown.
- **"Patient data?"** None in the demo. Demo patients are synthetic and labelled so; PRO-ACT stays local, never in git.

## Fallbacks
- **Tunnel or venue Wi-Fi fails:** do the neck test on the laptop webcam at http://localhost:5173/necksense/. The live
  update works the same. Phone hotspot as a second option (eduroam blocks device-to-device).
- **Webcam fails or bad light:** skip the live test; the head replay uses the demo patient's synthetic tests at
  months 0 and 3. Say "here's a recorded test".
- **API down:** the app falls back to bundled demo data by itself ("Offline demo data" in the sidebar). Keep talking;
  skip the live sensor step.
- **Model page empty:** step 2 above wasn't run on this laptop. Quote the numbers from this script instead.
- **Laptop dies:** play the backup video from a phone.
- **No internet at all:** everything is local except the MediaPipe files for the webcam test. Open
  `/necksense/` once beforehand so the browser caches them.

## TODO before Sunday 11:00
- [ ] Record the backup video (human): full 3-minute run, screen and voice.
- [ ] Real feasibility run of the webcam test: 3 normal and 3 deliberately slow runs (results → T13).
- [ ] Rehearse twice with a timer on the demo laptop, through the tunnel.
