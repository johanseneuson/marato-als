# Design brief: unslop everything

Every page (dashboard, NeckSense, explainer, README/Devpost text) follows this. Goal: it should look like a tool a
neurology unit at Bellvitge would actually use, and read like a careful paper, not like an AI demo.

## What "slop" means here (remove on sight)
- Decoration that carries no information: gradients, glows, glassmorphism, blurred blobs, drop shadows on everything,
  emoji, sparkles, pill badges on every noun, icons next to every heading, animated counters.
- Generic dashboard grammar: a grid of identical cards, 4 KPI tiles at the top, uppercase grey section labels on every box,
  "insights" panels. Each screen has **one** main thing; the rest is supporting.
- Marketing copy: "AI-powered", "seamless", "revolutionize", "empower", "unlock", "cutting-edge", "leveraging",
  "comprehensive", "robust", exclamation marks, rhetorical questions, three-adjective lists, em-dash chains.
- Numbers without provenance. Every number on screen comes from the API, a results file or a cited source, and you can
  hover or tap it to see where it came from and on what data (real PRO-ACT vs synthetic).
- Motion for its own sake. Things move only to show change: a forecast moving after a visit, a threshold being crossed.

## Visual system (tokens live in `app/src/styles.css`; the explainer and NeckSense reuse the same values)
- Paper, not app chrome: background `#f6f5f1`, surfaces `#ffffff`, hairlines `#e2e0d8`, ink `#141414`, ink-2 `#55534d`.
- One accent per meaning, used sparingly: nutrition / swallowing `#2a6fbf` (blue), breathing / NIV `#d4572a` (orange),
  alert `#b42318`, synthetic data `#8a6d00` on `#fbf3d4`. Nothing else is coloured.
- Type: one sans for UI (`Inter`, fallback system-ui), one serif for explainer prose and figure titles (`Source Serif 4`,
  fallback Georgia). Scale 12 / 14 / 16 / 20 / 28 / 40. Tabular figures for all numbers. Sentence case everywhere.
- Spacing on a 4 px grid; generous whitespace; max text width 68ch. Radius 6 px (not 14). Borders 1 px hairlines,
  no shadows except a single subtle one on floating panels.
- Charts: thin lines (1.5 px), direct labels at line ends instead of legends where possible, light grid, uncertainty as a
  soft band, thresholds as dashed lines with a text label. Axis text 11 px muted.
- Figures (explainer): framed card with "Fig. N" + title in serif, one-line hint ("drag the slider to move through 24
  months"), a live readout, and a source line under it. Same small model drives the drawing and the numbers.
- Must look right at 1440 px and 390 px wide. Check zoomed in at 200%. Keyboard reachable, visible focus, contrast AA.

## Copy rules
- Plain, short, specific, calm. Say what it is and what it isn't ("research prototype, not a medical device").
- Clinician view: clinical vocabulary (ALSFRS-R, FVC % predicted, NIV, PEG/RIG). Family view: no jargon, no fear words.
- Uncertainty in words and numbers: "likely within 2 to 5 months (80% range)".
- Label synthetic data every time it appears, in the same place and style.

## The explainer page (`/how`)
A single scrolling page that explains the whole project, in the spirit of Anima/Anatomy figures (an object you can
operate, sourced numbers) and SeeCode diagrams (a system that builds itself, hover to trace a path). Sections:
1. **The problem**: an anatomical figure (head, neck, chest; tongue, pharynx, oesophagus, diaphragm, lungs) where
   swallowing and breathing weaken over months; a time slider; bulbar vs spinal onset toggle. Driven by the synthetic
   cohort's decline model; thresholds light up when crossed. Cite the clinical thresholds (memory/LITERATURE.md).
2. **The question**: which comes first and when, and why timing matters (EAN 2024; cite).
3. **The data**: PRO-ACT cohort numbers from results files; what's real vs inferred (proxy outcomes).
4. **The model**: animated system diagram: visit → features → two landmark survival models → curves → which-first →
   act-before date → summaries. Hover a node to trace its inputs and outputs; step-through mode.
5. **Updating every visit**: a small replay showing the forecast tightening as visits arrive (reuse API).
6. **The sensor**: NeckSense head-motion features (webcam/AirPods) and the passive-monitoring idea, clearly marked as
   prototype + synthetic.
7. **Does it work?**: dynamic vs first-visit performance, calibration, subgroups, from `/api/model` / results files.
8. **Limits**: proxy outcomes, trial population, no patient sensor data, not a medical device.
9. **How we built it**: 5 people, many agents, tickets and the board (numbers from GitHub at build time).
