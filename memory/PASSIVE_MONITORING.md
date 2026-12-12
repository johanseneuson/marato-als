# Passive daily AirPods head-motion monitoring: research (#34)

Idea (Johan): use the AirPods people already wear to track everyday head movement against their own baseline. When a
slow decline persists, prompt the 60 s NeckSense test. If the test confirms it, flag "earlier clinic visit recommended"
and feed the forecast.

**Verdict: GO for the demo, with a simulated month, clearly labelled synthetic. NO-GO as a claim that it works.**
Two unknowns decide feasibility. First, whether iOS delivers AirPods motion in the background (Q1, unconfirmed). Second,
whether everyday head-turn features track ALS (Q2: shown for limbs, never for the head). The design works without
background access: collect while the app is in the foreground or playing audio, and keep the active test as the anchor.

## Q1. Can an iOS app read `CMHeadphoneMotionManager` all day?
- **Background delivery: `[unconfirmed]`.** Apple's class reference documents start/stop of device-motion updates and
  `isDeviceMotionAvailable`, and says nothing on background behaviour.
  Developer-forum reports, not documentation:
  - updates stop shortly after the app leaves the foreground ([thread 715100](https://developer.apple.com/forums/thread/715100));
  - there is no Watch-style workout session for AirPods posture tracking ([thread 713730](https://developer.apple.com/forums/thread/713730));
  - one developer reports motion callbacks keep running while a background Core Location session is active
    ([thread 841001](https://developer.apple.com/forums/thread/841001)).
  Treat all of these as hypotheses to test on a device.
- **Models `[unconfirmed]`.** Apple sample code names "AirPods Pro 2 or AirPods 4" as examples of headphones with motion
  support. A community project lists AirPods Pro 1/2, AirPods Max, AirPods 3 and Beats Fit Pro. Gússem's Xcode type-check
  passed (LOG 12:28), but no device run yet.
- **Sampling rate `[unconfirmed]`.** "About 25 Hz" is in our iOS README but not sourced. WWDC23 mentions a higher-rate
  option. Measure it in #26: log timestamps, compute the median Δt.
- **Wear detection.** `headphoneMotionManagerDidConnect` / `DidDisconnect` exist (our app uses them). Whether they also
  fire on in-ear/out-of-ear is `[unconfirmed]`. Fallback: treat a gap in samples longer than 5 s as "not worn".
- **Battery: unknown.** Measure it: 1 h streaming with the screen off vs a control hour.
- **Known artefact:** yaw jumps when Spatial Audio becomes active ([thread 844940](https://developer.apple.com/forums/thread/844940)).
  Use yaw *velocity*, not absolute yaw. That is already our choice.

## Q2. Literature
- **Passive limb sensors already track ALS** `[confirmed]`. Gupta et al. 2023, *Nat Commun*, doi:10.1038/s41467-023-40917-3 (Europe PMC abstract):
  > "wearable sensors, worn on four limbs at home during natural behavior, to quantify motor function and disease progression in 376 individuals with amyotrophic lateral sclerosis [...] automatically detects and characterizes submovements from passively collected accelerometer data"
  > "scores that progress faster than the gold standard [ALSFRS-R] (-0.86 ± 0.70 SD/year versus -0.73 ± 0.74 SD/year), resulting in smaller clinical trial sample size estimates (N = 76 versus N = 121)"
  - **This is the template:** detect natural head-turn submovements and characterise their peak velocity and smoothness.
- **Wrist-worn, 6 months** `[confirmed]`. Straczkiewicz et al. 2024, *eBioMedicine*, doi:10.1016/j.ebiom.2024.105036:
  > "Twenty PALS wore a wearable accelerometer [...] on their wrist for six months [...] PALS with higher Q1-12 performed more upper limb movements, and these movements were faster"
- **Field maturity** `[confirmed]`. Musson et al. 2025, *JMIR*, doi:10.2196/68479: a systematic review of digital devices for
  free-living physical behaviour in MND, which calls for consensus on standardising collection and reporting.
- **Head movement in ALS (lab, active)** `[confirmed]`. Pancani et al. 2017 (see LITERATURE.md): lower velocity, smoothness
  and more coupling, most of all in extension and lateral flexion.
- **Earables for head tracking**: lab only. The eSense earbud study tracked head rotation to "a few degrees" in 10 volunteers
  (Cambridge, earcomp19) `[unconfirmed: search snippet, PDF not opened]`.
- **No study found of passive head motion from earbuds in ALS or other neuromuscular disease** `[unconfirmed absence,
  one search]`. If it holds, that is the novelty.

## Q3. Everyday features: robust vs confounded
| feature | why | confounders → control |
|---|---|---|
| **p90 peak yaw velocity of natural head turns** (turn = yaw velocity above 30°/s for at least 150 ms) | Gupta-style submovement; turns happen all day | activity (walking, driving) → only use segments where phone motion activity is "stationary" |
| **turn smoothness (LDLJ per turn)** | same metric as the active test | short turns → only turns of at least 20° amplitude |
| **pitch range used** (p5–p95 pitch over worn minutes) | extension is most affected (Pancani) | posture, sitting vs lying → stationary only, daytime only |
| **head-upright time** (fraction of worn minutes with pitch within 15° of personal upright) | head drop | reading, phone use (looking down) → compare within the same hours across days |
| turns per worn hour | activity proxy | mood, social context, wear time → a covariate, not an outcome |

Per day, keep a feature only if there were at least 30 worn stationary minutes and at least 50 turns. Otherwise mark the day
missing (`[assumed]` thresholds, to tune on data).

## Q4. Change detection
- Personal baseline from the first 14 valid days: median and MAD of each daily feature on a log scale.
- **One-sided CUSUM** on standardised daily values (decline direction), with slack k = 0.5 SD and threshold h = 5
  `[assumed, standard textbook defaults]`. Reset after an alert and re-baseline after a clinic visit.
- **Alert rule:** CUSUM on 2 or more of the 3 movement features within 7 days → prompt the active NeckSense test.
  If the active test is below the person's own previous tests by more than 1 SD on peak velocity → "earlier clinic visit
  recommended", and the test result goes to `POST /api/sensor` as usual.
- **False-alarm rate and detection delay: not known.** They have to be measured by simulation (proposed ticket A) under
  stated noise assumptions. No number should go into the pitch before then.

## Q5. Privacy
- On device: raw samples stay on the phone, and only daily aggregates are stored (5 numbers per day).
- What leaves the phone: nothing, unless the person taps "share with my clinic". Then it's the daily aggregates and the
  active-test features, the same 4 fields as CONTRACT `sensor`.
- No audio, no location. If a Core Location session were ever used to keep motion alive (Q1), location must be discarded
  on device and the person told. That is a real trade-off; prefer foreground or audio sessions.

## Recommended design
passive (worn minutes, daily aggregates) → CUSUM alert → **active 60 s NeckSense test** → clinic flag + forecast input.
The active test is the anchor: passive data only decides *when* to ask for it.

## Demo plan (synthetic)
- A simulated month for one synthetic patient: 60 days of daily aggregates. Normal for 30 days, then a slow decline in
  turn velocity (an assumed 2% per week) with day-to-day noise.
- Screen: a sparkline per feature with a personal baseline band. A CUSUM bar fills up, the alert fires, and the active test
  is "taken" (the existing NeckSense replay) and confirms it. The forecast panel shows "earlier visit suggested".
- Label: "SYNTHETIC: simulated daily data".

## Proposed build tickets
- **A (#54). Simulator and detector** (`core/passive.py`, `tests/test_passive.py`, `paper/results/T<n>.md`). Synthetic daily
  aggregates plus CUSUM. Report the false-alarm rate per person-year and the median detection delay over a grid of noise
  and decline rates.
- **B (#55). Dashboard card** (`app/src/passive/**`). A 60-day sparkline per feature, a baseline band, the CUSUM bar and the
  alert → "take the neck test" button. It reads `fixtures/passive_example.json`.
- **C (#56). iOS spike on a device** (`sensor/ios/**`, human with Mac + AirPods). Measure the sampling rate, whether updates keep
  coming with the screen locked (audio session playing; and without), the in-ear/out-of-ear callbacks, and 1 h battery
  cost. Answers Q1.
