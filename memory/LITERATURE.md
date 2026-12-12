# Literature: verified claims

Rule: `[confirmed]` = we opened the source (the PDF in the team Drive `Bibliografia/`, or the abstract via the Europe PMC API, or the PMC page) and the quote below is copied from it.
`[unconfirmed]` = not checked yet, do not state as fact. BibTeX keys are in `paper/refs.bib` (only confirmed entries).
Checked 2026-12-12 (ticket #16).

## The challenge's reference model
**Lizio et al. 2026** `lizio2026` · BMJ Neurol Open 8:e001336 · doi:10.1136/bmjno-2025-001336 · Drive PDF `[confirmed]`
- Logistic models predicting PEG within 6 months. Development n=263 (3 Italian centres), external validation n=116.
  > "In the development cohort (n=263; median age 63.8 years), 138 patients (52.5%) underwent PEG within 6 months."
- The best model uses age, the ALSFRS-R bulbar subscore and FVC%. The nutritional model uses age, onset site, NIV, BMI and weight loss.
  > "The Anamnestic and Functional Prediction Model, incorporating age, bulbar subscore of [...] (ALSFRS-r) and forced vital capacity (%), demonstrated strong predictive performance (Brier score: 0.1230 [...] c-index 0.91)"
- Our angle: a single prediction for a fixed 6-month horizon from one visit; it doesn't model NIV as a competing outcome. The challenge page says the same `[unconfirmed: page paraphrase]`.

## Gastrostomy timing
- **Weight loss > 10% as a guideline trigger** `[confirmed, Lizio 2026 citing guidelines]`
  > "Current guidelines consider bulbar symptoms, insufficient nutrition indicated by weight loss exceeding 10%, and respiratory function as crucial factors in determining the appropriate timing for the insertion of PEG."
- **FVC 50–60% and PEG** `[confirmed, Lizio 2026]`
  > "Previous studies suggested considering PEG placement when a patient's forced vital capacity (FVC%) falls below 50%–60% of predicted values."
- **AAN 2009: PEG risk rises below 50% FVC** `miller2009` · Neurology 73(15):1218–1226 · doi:10.1212/WNL.0b013e3181bc0141 · PMC page `[confirmed]`
  > "The risk of PEG placement increased when the FVC declined below 50% of predicted (Class III)."
- **EAN 2024 guideline: discuss early, NIV first if respiratory insufficiency** `vandamme2024` · Eur J Neurol 31:e16264 · doi:10.1111/ene.16264 · Drive PDF `[confirmed]`
  > "Discuss gastrostomy at an early stage, and at regular intervals as ALS progresses, taking into account [...] ability to swallow, weight loss, respiratory function [...]"
  > "In case of respiratory insufficiency, first introduce NIV [...] If there is respiratory insufficiency, perform the gastrostomy with the patient established on NIV."
  > "If a person is referred for a gastrostomy it should take place without delay."
  - EAN gives **no numeric weight or FVC threshold** in those recommendations (checked the nutrition and respiratory chapters).

## NIV start criteria
- **EAN 2024** `[confirmed]`
  > "NIV should be offered to all patients with ALS with either symptoms, signs, or laboratory investigations supportive of respiratory insufficiency."
- **AAN 2009** `[confirmed]`
  > "NIV should be considered to treat respiratory insufficiency in ALS, both to lengthen survival and to slow the rate of FVC decline (Level B)."
  > "Nocturnal oximetry may be considered to detect hypoventilation (regardless of the FVC) (Level C)." · "SNP may be considered to detect hypercapnia and nocturnal hypoxemia (Level C)."
  - One trial cited there: "NIV was initiated based on orthopnea with an MIP <−60 cm or symptomatic hypercapnia."
  - AAN 2009 does **not** state "FVC < 50%" as an NIV criterion in its text.
- **FVC ≤ 50% as a ventilatory-support threshold** `[confirmed, Pavey 2026 abstract]`
  > "[...] reduced FVC ≤50% predicted [...], a threshold indicating need for ventilatory support."
- **⇒ CONTRACT outcome proxies:**
  - Nutrition, weight loss ≥ 10%: supported (Lizio, citing guidelines).
  - NIV, FVC < 50%: supported (Pavey). Strictly it should be ≤ 50%.
  - ALSFRS-R item cut-offs (q3 ≤ 2, q11 ≤ 3, q12 ≤ 3): `[assumed]`, no source found. King's staging uses "need for gastrostomy / NIV", not item cut-offs.

## Natural history and milestones
- **PRECISION-ALS, 21,820 people, 9 European centres** `caravaca2025` · ALS FTD 26:8–19 · doi:10.1080/21678421.2024.2448535 · Drive PDF `[confirmed]`
  > "Median time from diagnosis to NIV initiation in those diagnosed between 2010 and 2019 was 3.61 years. Significant differences between ALS clinical center cohorts were seen in time to gastrostomy insertion, time to NIV initiation, and in overall survival time."
  > "Prognostic factors for survival included age at onset, baseline vital capacity, progression rate, diagnostic delay, site of onset, and C9orf72-positive status."
- **Genetic variants and trajectories (PRECISION-ALS)** `mcfarlane2025` · doi:10.1080/21678421.2025.2450805 · Drive PDF `[confirmed]`
  > "21,820 ALS patients were identified, 9,887 underwent genetic testing [...]"
- **Survival** `chio2009` · doi:10.3109/17482960802566824 · Drive PDF `[confirmed]`
  > "The median survival time from onset to death ranges from 20 to 48 months, but 10–20% of ALS patients have a survival lon[ger than 10 years]"
  - Text cut in the extraction; check the end of the sentence in the PDF before quoting it.
- **EAN 2024** `[confirmed]`
  > "The median survival of people with ALS is limited to 3 years after disease onset, mostly due to respiratory failure."

## Staging (milestones = our two outcomes)
- **King's staging** `roche2012` · Brain · doi:10.1093/brain/awr351 · Drive PDF `[confirmed]`
  > "Stage 4A: need for gastrostomy; and Stage 4B: need for non-invasive ventilation."
- **MiToS** `chio2015` · JNNP · doi:10.1136/jnnp-2013-306589 · Drive PDF `[confirmed]`
  > "Clinical milestones in ALS progression were defined by loss of independence in four key domains on the ALS Functional Rating Scale (ALSFRS): swallowing, walking/self-care, communicating and breathing."

## Scales and data
- **ALSFRS-R harmonised SOP** `shefner2024` · ALS FTD 25(1-2):26–33 · doi:10.1080/21678421.2023.2260832 · Drive PDF `[confirmed]`
  > "The ALS Functional Rating Scale-Revised is the most commonly used primary outcome measure in current ALS clinical trials."
- **PRO-ACT** `zach2015` · Neurotherapeutics · doi:10.1007/s13311-015-0336-z · Drive PDF `[confirmed]`
  > "The PRO-ACT database currently consists of >8600 ALS patient records from 17 completed clinical trials"
  > "[...] includes [...] ALS Functional Rating Score, original (ALSFRS) and revised (ALSFRS-R); forced vital capacity; slow vital capacity; [...] vital signs"
  - Representativeness caveat for the paper: "compared with patients observed in the clinic, patients with ALS in PRO-ACT were, on average, younger, had somewhat slower disease pr[ogression]".
- **VOC-ALS** `dubbioso2024` · Sci Data 11:800 · doi:10.1038/s41597-024-03597-2 · Europe PMC abstract `[confirmed]`
  > "This dataset consists of 1224 voice signals recorded from 153 participants: 51 healthy controls [...] and 102 ALS patients [...] recorded using a smartphone application (Vox4Health)"

## Sensor add-on (NeckSense)
- **Pancani et al. 2017**, the head-motion IMU study in ALS `pancani2017` · PLoS ONE 12:e0169019 · doi:10.1371/journal.pone.0169019 · Europe PMC abstract `[confirmed]`
  > "thirteen patients with ALS and [...] thirteen age-matched controls [...] wearing two inertial sensors attached on the forehead and sternum [...] indices of velocity, smoothness and movement coupling (intended as a measure of undesired out of plane movements)."
  > "The ability to extend the head backward and flex it laterally were the most compromised, with significantly lower angular velocity (P < 0.05, Cohen's d > 0.8), reduced smoothness and greater presence of coupled movements"
  - Implication for us: extension and lateral flexion are more affected than the nod. Consider adding a "look up" segment to the features (the webcam routine has one).
- **Neck flexion weakness and FVC (the "2025 study, 62 pts")** `pavey2026` · ALS FTD 27:256–262 (published 2026) · doi:10.1080/21678421.2025.2557939 · Europe PMC abstract `[confirmed]`
  > "There was a significant reduction of FVC in ALS patients with weak NF (ALS_NFweakness 70.0 ± 7.2%; ALS_NFnormal 86.8 ± 2.4% predicted, p = 0.038)."
- Neck flexor weakness predicts survival (Japanese multicentre cohort, JNNP 2013) `[unconfirmed]`: page blocked (403) and DOI not verified.
- "No published study uses earbuds for head control in ALS" `[unconfirmed]`: absence claim, not searched systematically.
- LDLJ smoothness metric (Balasubramanian et al. 2015) `[unconfirmed]`: not opened yet.
- AirPods head-motion support per model (Apple CMHeadphoneMotionManager) `[unconfirmed]`.

## Ideas not pursued (sensor vote #21: NeckSense only)
- SpiroSmart phone spirometry, "~5% error in 52 healthy subjects" `[unconfirmed]`
- Sonar thoraco-abdominal asynchrony correlated with FVC, r = −0.77 `[unconfirmed]`
