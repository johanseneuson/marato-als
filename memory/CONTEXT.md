# Context: challenge, rules, data, people

Sources read 2026-12-12: event page https://www.fib.upc.edu/ca/la-marato (incl. T&C at bitsxlamarato.fib.upc.edu/mybits/terms_and_conditions/),
Slack channel #repte-menjar-i-respirar-amb-seguretat.

## Schedule [confirmed, event page]
- Sat 12 Dec: hacking all day, dinner 21:00, venue closes 23:00.
- **Sun 13 Dec: 12:00 hacking ends · 13:30 DemoFair (projects shown to the jury) · 15:30 closing.**
- FIB students wanting ECTS: upload the project to Devpost and defend it in person at the DemoFair.

## Judging [confirmed, T&C]
- Three criteria, weighed equally: **Technology, Idea & Innovation, Learning**. Extra points for design and usability.
- Demos strongly encouraged, pitches discouraged → the live demo is the pitch.

## The challenge [confirmed, event page; paraphrased]
Proposed by IDIBELL. In ALS, dysphagia → weight loss, malnutrition, aspiration risk. Gastrostomy (PEG/RIG) timing is hard:
too late = malnourished + weak breathing → risky procedure; too early = unnecessary procedure. Respiratory muscles also weaken
and non-invasive ventilation (NIV) is often needed. Question: can we anticipate, per patient, when gastrostomy will be needed,
and whether respiratory decline will come first?
Suggested tasks:
1. Predict from routine visit data (ALSFRS-R, weight, lung function) when nutritional problems become significant.
2. Predict when breathing meets NIV start criteria, and whether that comes before the nutritional problem.
3. **Update the prediction at every visit.**
4. Present it simply for neurologists, patients and families (app, dashboard, visualisation).
Guidelines recommend gastrostomy before respiratory decline. Existing model cited: Lizio et al., 2026 [unconfirmed details:
the page says existing models use few patients, predict once, don't model nutrition and breathing together].
Any method allowed; reproducing a published model then improving it is a suggested start. Partial solutions welcome.

## Data
- **PRO-ACT**: largest open ALS trial DB (ALSFRS-R, weight, FVC, respiratory items, NIV use, survival). No direct gastrostomy/NIV
  dates; infer from ALSFRS-R items (organisers offer help). [confirmed, event page]
- Slack, org "djg": if you have registered at PRO-ACT, DM `@[Org] djg` for a subset of the data. [confirmed, Slack, 11 Dec 21:40]
- Slack, 12 Dec 10:33: a participant shared files named like `..._Sample_VOC-ALS_bitsxLaMarato2026` and `2026_07_29_PROACT_ALL_FORMS`
  (zip) → the organisers seem to distribute a VOC-ALS sample and a PRO-ACT export. [unconfirmed: ask in channel / djg]
- **VOC-ALS**: voice recordings of people with ALS (Synapse registration). https://pmc.ncbi.nlm.nih.gov/articles/PMC11271596
- Data never goes in git: put it in `data/` (gitignored). Until real data arrives, use the synthetic cohort (clearly labelled).

## People [confirmed, Slack]
- Pedro Martínez: mentor, UPC/BSC research; contact for MareNostrum (MN5) usage.
- Sergi Ramírez: mentor, PhD student AI/FIB: AI, data science, statistics, programming.
- Org contact: bitsxlamarato.comunicacio.fib@upc.edu

## Rules to remember [confirmed, T&C]
- Pre-existing ideas and open-source code allowed; only work done during the event is judged.
- Hacking stops at the deadline; only small fixes afterwards.
- Max 4 people per team; we are 4. Devpost upload by Sun 12:00 (#anuncis).

## What IDIBELL and the jury will check [confirmed, read 2026-12-12]
- Caravaca long deck (Slack link, slide 29) "six questions before you hand in": time zero · who is missing (left truncation,
  trial selection) · censoring + competing risks · predicting a need or a decision · split by patient, no future info ·
  calibration and use outside PRO-ACT. Slide 26 traps: time zero, visit-level split, future info, event-defining items as
  predictors. Slide 27: discrimination + calibration per horizon + net benefit; landmarking; report with TRIPOD+AI.
- Organiser-suggested labels (decks): gastrostomy = q3 <= 1 (5a->5b confirms); NIV = q12 <= 3 (BiPAP). Old ALSFRS has no q12.
- Lluís Belanche (Slack, 12 Dec 12:44) is a mentor AND on the DemoFair jury: resampling by patient, no future info,
  leakage from event-defining scale items, calibration, missing data. Dr. Caravaca = clinical/survival contact.
- Tickets for the gaps: #194 leakage, #195 organiser labels, #196 censoring, #197 paper six questions + TRIPOD, #198 jury prep.
