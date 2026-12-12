# Ideas on the table

From Johan's research chat (11 Dec). Claims marked [unconfirmed] until a ticket verifies the source.

## A. NeckSense: AirPods head-motion test (Johan's favourite)
- 60 s guided routine with AirPods Pro/Max/3 (Apple `CMHeadphoneMotionManager`, iOS/macOS): nod, look up, turn L/R, hold head upright while reading aloud.
- Features after Pancani et al. 2017 (PLoS ONE, inertial sensors on forehead + sternum, ALS vs controls): velocity, smoothness, off-plane coupling, hold time. [unconfirmed]
- Why: neck flexor weakness linked to survival and respiratory impairment; weak neck flexion ↔ lower FVC (~70% vs 87% predicted, 2025 study, 62 pts). [unconfirmed]
- Gap: no published study using earbuds for head control in ALS → novel, but a prototype biomarker, not a diagnostic.
- Fallback that runs on any laptop: webcam head pose (MediaPipe Face Landmarker in the browser) with the same features.
- 3D: live head avatar (Three.js) + translucent "ghost heads" from earlier visits.
- Caveats: yaw re-centers when spatial audio starts → recalibrate; measures movement, not strength.
- Passive daily monitoring (researched in #34, `memory/PASSIVE_MONITORING.md`): GO as a synthetic-month demo, NO-GO as a claim. Template = Gupta 2023 (passive limb submovements, 376 ALS). iOS background AirPods motion is [unconfirmed]; the active 60 s test stays the anchor.

## B. "The ALS clinic in your pocket": phone + AirPods, 3-minute routine
1. Blow at the phone → lung function (SpiroSmart-style mic spirometry, ~5% error in 52 healthy subjects [unconfirmed]; very weak patients may not produce sound).
2. Read a sentence to the front camera → lip/jaw movement + voice (link to VOC-ALS).
3. Head movements with AirPods → neck strength proxy (idea A).
4. Typing/activity passively.
- 3D body whose regions (lungs, face/jaw, neck, hands, legs ≈ ALSFRS-R domains) change colour over visits.

## C. Nightwatch: sleep breathing by sonar
- Laptop/phone speaker emits 18–22 kHz chirps; echoes track chest vs belly → paradoxical-breathing (thoraco-abdominal asynchrony) score.
- ALS respiratory failure shows first as nocturnal hypoventilation; asynchrony correlated with FVC (r = −0.77) in one study. [unconfirmed]
- Limit: hypoventilation is a CO₂ problem; motion only gives a trend → "order a sleep study" signal, not a replacement.
- Demo: fake paradoxical breathing on stage, the 3D torso turns red.

## Core every idea plugs into (the challenge's actual ask)
Per-visit dynamic forecast: months until nutritional threshold (gastrostomy) and NIV criteria, and which comes first,
from ALSFRS-R + weight + FVC (+ sensor features), with a clinician dashboard and a gentle patient/family view.
